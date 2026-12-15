const projects = document.querySelector('.projects')
const translations = [...document.querySelectorAll('[data-en], [data-label]')].map(element => {
  const attribute = element.hasAttribute('data-label') ? 'aria-label' : null
  return {
    element, attribute,
    ru: attribute ? element.getAttribute(attribute) : element.textContent,
    en: element.dataset.label || element.dataset.en
  }
})

function setLanguage(language) {
  document.documentElement.lang = language
  for (const entry of translations) {
    if (entry.attribute) entry.element.setAttribute(entry.attribute, entry[language])
    else entry.element.textContent = entry[language]
  }
}

function setupSwitch(id, values, apply) {
  const buttons = document.querySelectorAll('#' + id + ' button')
  let selected = values[0]
  try {
    const saved = localStorage.getItem(id)
    if (values.includes(saved)) selected = saved
  } catch {}

  function select(value) {
    buttons.forEach((button, index) => {
      button.setAttribute('aria-pressed', String(values[index] === value))
    })
    apply(value)
  }

  buttons.forEach((button, index) => {
    button.addEventListener('click', () => {
      select(values[index])
      try { localStorage.setItem(id, values[index]) } catch {}
    })
  })
  select(selected)
}

setupSwitch('languages', ['ru', 'en'], setLanguage)
setupSwitch('views', ['grid', 'list'], view => projects.classList.toggle('rows', view === 'list'))

setupSwitch('categories', ['all', 'android', 'linux', 'dev', 'archive'], category => {
  for (const card of projects.children) {
    card.hidden = category === 'archive'
      ? !card.hasAttribute('data-archived')
      : category !== 'all' && card.dataset.kind !== category
  }
})
