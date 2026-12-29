import type { Locale } from '../types'

interface CountryMeta {
  ru: string
  en: string
  zh: string
  es: string
  aliases: string[]
}

export const EU_MEMBER_CODES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE',
  'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'
])

export function isEuMember(code: string): boolean {
  return EU_MEMBER_CODES.has(code.toUpperCase())
}

export const COUNTRIES: Record<string, CountryMeta> = {
  EU: { ru: 'Евросоюз', en: 'European Union', zh: '欧盟', es: 'Unión Europea', aliases: ['евросоюз', 'европа', 'ес', 'european union', 'europe', 'eu-zone', 'eurozone', 'euro'] },
  RU: { ru: 'Россия', en: 'Russia', zh: '俄罗斯', es: 'Rusia', aliases: ['россия', 'российская', 'рф', 'расия', 'москва', 'спб', 'питер', 'новосибирск', 'екатеринбург', 'казань', 'самара', 'воронеж', 'краснодар', 'russia', 'russian', 'moscow', 'petersburg', 'spb', 'msk', 'rus'] },
  BY: { ru: 'Беларусь', en: 'Belarus', zh: '白俄罗斯', es: 'Bielorrusia', aliases: ['беларусь', 'белоруссия', 'минск', 'belarus', 'minsk', 'blr'] },
  UA: { ru: 'Украина', en: 'Ukraine', zh: '乌克兰', es: 'Ucrania', aliases: ['украина', 'киев', 'ukraine', 'kyiv', 'kiev', 'ukr'] },
  KZ: { ru: 'Казахстан', en: 'Kazakhstan', zh: '哈萨克斯坦', es: 'Kazajistán', aliases: ['казахстан', 'алматы', 'астана', 'нурсултан', 'kazakhstan', 'almaty', 'astana', 'kaz'] },
  UZ: { ru: 'Узбекистан', en: 'Uzbekistan', zh: '乌兹别克斯坦', es: 'Uzbekistán', aliases: ['узбекистан', 'ташкент', 'uzbekistan', 'tashkent', 'uzb'] },
  KG: { ru: 'Кыргызстан', en: 'Kyrgyzstan', zh: '吉尔吉斯斯坦', es: 'Kirguistán', aliases: ['кыргызстан', 'киргизия', 'бишкек', 'kyrgyzstan', 'bishkek'] },
  AM: { ru: 'Армения', en: 'Armenia', zh: '亚美尼亚', es: 'Armenia', aliases: ['армения', 'ереван', 'armenia', 'yerevan', 'arm'] },
  GE: { ru: 'Грузия', en: 'Georgia', zh: '格鲁吉亚', es: 'Georgia', aliases: ['грузия', 'тбилиси', 'georgia', 'tbilisi', 'geo'] },
  AZ: { ru: 'Азербайджан', en: 'Azerbaijan', zh: '阿塞拜疆', es: 'Azerbaiyán', aliases: ['азербайджан', 'баку', 'azerbaijan', 'baku', 'aze'] },
  MD: { ru: 'Молдова', en: 'Moldova', zh: '摩尔多瓦', es: 'Moldavia', aliases: ['молдова', 'кишинев', 'кишинёв', 'moldova', 'chisinau', 'mda'] },
  US: { ru: 'США', en: 'United States', zh: '美国', es: 'Estados Unidos', aliases: ['сша', 'америка', 'штаты', 'соединенные штаты', 'usa', 'united states', 'america', 'new york', 'los angeles', 'miami', 'dallas', 'chicago', 'seattle', 'silicon', 'ashburn', 'san jose', 'atlanta', 'buffalo', 'nyc', 'lax', 'sjc'] },
  CA: { ru: 'Канада', en: 'Canada', zh: '加拿大', es: 'Canadá', aliases: ['канада', 'торонто', 'монреаль', 'ванкувер', 'canada', 'toronto', 'montreal', 'vancouver', 'can'] },
  MX: { ru: 'Мексика', en: 'Mexico', zh: '墨西哥', es: 'México', aliases: ['мексика', 'mexico', 'mex'] },
  BR: { ru: 'Бразилия', en: 'Brazil', zh: '巴西', es: 'Brasil', aliases: ['бразилия', 'сан-паулу', 'brazil', 'sao paulo', 'bra'] },
  AR: { ru: 'Аргентина', en: 'Argentina', zh: '阿根廷', es: 'Argentina', aliases: ['аргентина', 'буэнос', 'argentina', 'buenos aires', 'arg'] },
  CL: { ru: 'Чили', en: 'Chile', zh: '智利', es: 'Chile', aliases: ['чили', 'chile', 'santiago', 'chl'] },
  CO: { ru: 'Колумбия', en: 'Colombia', zh: '哥伦比亚', es: 'Colombia', aliases: ['колумбия', 'colombia', 'bogota', 'col'] },
  GB: { ru: 'Великобритания', en: 'United Kingdom', zh: '英国', es: 'Reino Unido', aliases: ['великобритания', 'британия', 'англия', 'лондон', 'манчестер', 'united kingdom', 'britain', 'england', 'london', 'manchester', 'uk', 'gbr', 'eng'] },
  DE: { ru: 'Германия', en: 'Germany', zh: '德国', es: 'Alemania', aliases: ['германия', 'франкфурт', 'берлин', 'мюнхен', 'нюрнберг', 'фалькенштейн', 'germany', 'frankfurt', 'berlin', 'munich', 'falkenstein', 'nuremberg', 'fra', 'deu', 'ger'] },
  NL: { ru: 'Нидерланды', en: 'Netherlands', zh: '荷兰', es: 'Países Bajos', aliases: ['нидерланды', 'голландия', 'амстердам', 'роттердам', 'netherlands', 'holland', 'amsterdam', 'rotterdam', 'ams', 'nld', 'ned'] },
  FR: { ru: 'Франция', en: 'France', zh: '法国', es: 'Francia', aliases: ['франция', 'париж', 'марсель', 'лион', 'france', 'paris', 'marseille', 'lyon', 'par', 'fra'] },
  ES: { ru: 'Испания', en: 'Spain', zh: '西班牙', es: 'España', aliases: ['испания', 'мадрид', 'барселона', 'валенсия', 'spain', 'madrid', 'barcelona', 'esp'] },
  PT: { ru: 'Португалия', en: 'Portugal', zh: '葡萄牙', es: 'Portugal', aliases: ['португалия', 'лиссабон', 'portugal', 'lisbon', 'prt'] },
  IT: { ru: 'Италия', en: 'Italy', zh: '意大利', es: 'Italia', aliases: ['италия', 'милан', 'рим', 'italy', 'milan', 'rome', 'ita'] },
  CH: { ru: 'Швейцария', en: 'Switzerland', zh: '瑞士', es: 'Suiza', aliases: ['швейцария', 'цюрих', 'женева', 'switzerland', 'zurich', 'geneva', 'che'] },
  AT: { ru: 'Австрия', en: 'Austria', zh: '奥地利', es: 'Austria', aliases: ['австрия', 'вена', 'austria', 'vienna', 'aut'] },
  BE: { ru: 'Бельгия', en: 'Belgium', zh: '比利时', es: 'Bélgica', aliases: ['бельгия', 'брюссель', 'belgium', 'brussels', 'bel'] },
  LU: { ru: 'Люксембург', en: 'Luxembourg', zh: '卢森堡', es: 'Luxemburgo', aliases: ['люксембург', 'luxembourg', 'lux'] },
  IE: { ru: 'Ирландия', en: 'Ireland', zh: '爱尔兰', es: 'Irlanda', aliases: ['ирландия', 'дублин', 'ireland', 'dublin', 'irl'] },
  SE: { ru: 'Швеция', en: 'Sweden', zh: '瑞典', es: 'Suecia', aliases: ['швеция', 'стокгольм', 'sweden', 'stockholm', 'swe'] },
  NO: { ru: 'Норвегия', en: 'Norway', zh: '挪威', es: 'Noruega', aliases: ['норвегия', 'осло', 'norway', 'oslo', 'nor'] },
  DK: { ru: 'Дания', en: 'Denmark', zh: '丹麦', es: 'Dinamarca', aliases: ['дания', 'копенгаген', 'denmark', 'copenhagen', 'dnk'] },
  FI: { ru: 'Финляндия', en: 'Finland', zh: '芬兰', es: 'Finlandia', aliases: ['финляндия', 'хельсинки', 'finland', 'helsinki', 'hel', 'fin'] },
  IS: { ru: 'Исландия', en: 'Iceland', zh: '冰岛', es: 'Islandia', aliases: ['исландия', 'рейкьявик', 'iceland', 'reykjavik', 'isl'] },
  PL: { ru: 'Польша', en: 'Poland', zh: '波兰', es: 'Polonia', aliases: ['польша', 'варшава', 'краков', 'гданьск', 'вроцлав', 'poland', 'warsaw', 'krakow', 'gdansk', 'waw', 'pol'] },
  CZ: { ru: 'Чехия', en: 'Czechia', zh: '捷克', es: 'Chequia', aliases: ['чехия', 'прага', 'czech', 'czechia', 'prague', 'cze'] },
  SK: { ru: 'Словакия', en: 'Slovakia', zh: '斯洛伐克', es: 'Eslovaquia', aliases: ['словакия', 'братислава', 'slovakia', 'bratislava', 'svk'] },
  HU: { ru: 'Венгрия', en: 'Hungary', zh: '匈牙利', es: 'Hungría', aliases: ['венгрия', 'будапешт', 'hungary', 'budapest', 'hun'] },
  RO: { ru: 'Румыния', en: 'Romania', zh: '罗马尼亚', es: 'Rumanía', aliases: ['румыния', 'бухарест', 'romania', 'bucharest', 'rou'] },
  BG: { ru: 'Болгария', en: 'Bulgaria', zh: '保加利亚', es: 'Bulgaria', aliases: ['болгария', 'софия', 'bulgaria', 'sofia', 'bgr'] },
  GR: { ru: 'Греция', en: 'Greece', zh: '希腊', es: 'Grecia', aliases: ['греция', 'афины', 'greece', 'athens', 'grc'] },
  HR: { ru: 'Хорватия', en: 'Croatia', zh: '克罗地亚', es: 'Croacia', aliases: ['хорватия', 'загреб', 'croatia', 'zagreb', 'hrv'] },
  RS: { ru: 'Сербия', en: 'Serbia', zh: '塞尔维亚', es: 'Serbia', aliases: ['сербия', 'белград', 'serbia', 'belgrade', 'srb'] },
  SI: { ru: 'Словения', en: 'Slovenia', zh: '斯洛文尼亚', es: 'Eslovenia', aliases: ['словения', 'люблян', 'slovenia', 'svn'] },
  AL: { ru: 'Албания', en: 'Albania', zh: '阿尔巴尼亚', es: 'Albania', aliases: ['албания', 'тирана', 'albania', 'tirana', 'alb'] },
  MK: { ru: 'Северная Македония', en: 'North Macedonia', zh: '北马其顿', es: 'Macedonia del Norte', aliases: ['македония', 'macedonia', 'mkd'] },
  ME: { ru: 'Черногория', en: 'Montenegro', zh: '黑山', es: 'Montenegro', aliases: ['черногория', 'montenegro', 'mne'] },
  EE: { ru: 'Эстония', en: 'Estonia', zh: '爱沙尼亚', es: 'Estonia', aliases: ['эстония', 'таллин', 'estonia', 'tallinn', 'est'] },
  LV: { ru: 'Латвия', en: 'Latvia', zh: '拉脱维亚', es: 'Letonia', aliases: ['латвия', 'рига', 'latvia', 'riga', 'lva'] },
  LT: { ru: 'Литва', en: 'Lithuania', zh: '立陶宛', es: 'Lituania', aliases: ['литва', 'вильнюс', 'lithuania', 'vilnius', 'ltu'] },
  CY: { ru: 'Кипр', en: 'Cyprus', zh: '塞浦路斯', es: 'Chipre', aliases: ['кипр', 'лимасол', 'никосия', 'cyprus', 'nicosia', 'limassol', 'cyp'] },
  TR: { ru: 'Турция', en: 'Turkey', zh: '土耳其', es: 'Turquía', aliases: ['турция', 'стамбул', 'анкара', 'измир', 'turkey', 'turkiye', 'istanbul', 'ankara', 'ist', 'tur'] },
  IL: { ru: 'Израиль', en: 'Israel', zh: '以色列', es: 'Israel', aliases: ['израиль', 'тель-авив', 'israel', 'tel aviv', 'isr'] },
  AE: { ru: 'ОАЭ', en: 'UAE', zh: '阿联酋', es: 'EAU', aliases: ['оаэ', 'дубай', 'абу-даби', 'эмираты', 'uae', 'emirates', 'dubai', 'abu dhabi', 'are'] },
  SA: { ru: 'Саудовская Аравия', en: 'Saudi Arabia', zh: '沙特阿拉伯', es: 'Arabia Saudita', aliases: ['саудовская', 'riyadh', 'saudi', 'sau'] },
  QA: { ru: 'Катар', en: 'Qatar', zh: '卡塔尔', es: 'Catar', aliases: ['катар', 'doha', 'qatar', 'qat'] },
  BH: { ru: 'Бахрейн', en: 'Bahrain', zh: '巴林', es: 'Baréin', aliases: ['бахрейн', 'bahrain'] },
  OM: { ru: 'Оман', en: 'Oman', zh: '阿曼', es: 'Omán', aliases: ['оман', 'oman'] },
  IR: { ru: 'Иран', en: 'Iran', zh: '伊朗', es: 'Irán', aliases: ['иран', 'тегеран', 'iran', 'tehran', 'irn'] },
  EG: { ru: 'Египет', en: 'Egypt', zh: '埃及', es: 'Egipto', aliases: ['египет', 'каир', 'egypt', 'cairo', 'egy'] },
  ZA: { ru: 'ЮАР', en: 'South Africa', zh: '南非', es: 'Sudáfrica', aliases: ['юар', 'south africa', 'johannesburg', 'cape town', 'zaf'] },
  NG: { ru: 'Нигерия', en: 'Nigeria', zh: '尼日利亚', es: 'Nigeria', aliases: ['нигерия', 'nigeria', 'lagos', 'nga'] },
  KE: { ru: 'Кения', en: 'Kenya', zh: '肯尼亚', es: 'Kenia', aliases: ['кения', 'kenya', 'nairobi', 'ken'] },
  IN: { ru: 'Индия', en: 'India', zh: '印度', es: 'India', aliases: ['индия', 'мумбаи', 'дели', 'india', 'mumbai', 'delhi', 'bangalore', 'ind'] },
  PK: { ru: 'Пакистан', en: 'Pakistan', zh: '巴基斯坦', es: 'Pakistán', aliases: ['пакистан', 'pakistan', 'pak'] },
  BD: { ru: 'Бангладеш', en: 'Bangladesh', zh: '孟加拉国', es: 'Bangladés', aliases: ['бангладеш', 'bangladesh'] },
  TH: { ru: 'Таиланд', en: 'Thailand', zh: '泰国', es: 'Tailandia', aliases: ['таиланд', 'бангкок', 'thailand', 'bangkok', 'tha'] },
  VN: { ru: 'Вьетнам', en: 'Vietnam', zh: '越南', es: 'Vietnam', aliases: ['вьетнам', 'ханой', 'хошимин', 'vietnam', 'hanoi', 'vnm'] },
  ID: { ru: 'Индонезия', en: 'Indonesia', zh: '印度尼西亚', es: 'Indonesia', aliases: ['индонезия', 'джакарта', 'бали', 'indonesia', 'jakarta', 'bali', 'idn'] },
  MY: { ru: 'Малайзия', en: 'Malaysia', zh: '马来西亚', es: 'Malasia', aliases: ['малайзия', 'куала', 'malaysia', 'kuala', 'mys'] },
  PH: { ru: 'Филиппины', en: 'Philippines', zh: '菲律宾', es: 'Filipinas', aliases: ['филиппины', 'манила', 'philippines', 'manila', 'phl'] },
  SG: { ru: 'Сингапур', en: 'Singapore', zh: '新加坡', es: 'Singapur', aliases: ['сингапур', 'singapore', 'sgp', 'sin'] },
  HK: { ru: 'Гонконг', en: 'Hong Kong', zh: '香港', es: 'Hong Kong', aliases: ['гонконг', 'hong kong', 'hongkong', 'hkg'] },
  TW: { ru: 'Тайвань', en: 'Taiwan', zh: '台湾', es: 'Taiwán', aliases: ['тайвань', 'тайбэй', 'taiwan', 'taipei', 'twn'] },
  MO: { ru: 'Макао', en: 'Macau', zh: '澳门', es: 'Macao', aliases: ['макао', 'macau', 'macao'] },
  CN: { ru: 'Китай', en: 'China', zh: '中国', es: 'China', aliases: ['китай', 'пекин', 'шанхай', 'china', 'beijing', 'shanghai', 'shenzhen', 'chn'] },
  JP: { ru: 'Япония', en: 'Japan', zh: '日本', es: 'Japón', aliases: ['япония', 'токио', 'осака', 'japan', 'tokyo', 'osaka', 'jpn', 'nrt', 'hnd'] },
  KR: { ru: 'Южная Корея', en: 'South Korea', zh: '韩国', es: 'Corea del Sur', aliases: ['корея', 'сеул', 'south korea', 'korea', 'seoul', 'kor', 'icn'] },
  AU: { ru: 'Австралия', en: 'Australia', zh: '澳大利亚', es: 'Australia', aliases: ['австралия', 'сидней', 'мельбурн', 'australia', 'sydney', 'melbourne', 'aus'] },
  NZ: { ru: 'Новая Зеландия', en: 'New Zealand', zh: '新西兰', es: 'Nueva Zelanda', aliases: ['новая зеландия', 'new zealand', 'auckland', 'nzl'] },
  LK: { ru: 'Шри-Ланка', en: 'Sri Lanka', zh: '斯里兰卡', es: 'Sri Lanka', aliases: ['шри-ланка', 'sri lanka'] },
  NP: { ru: 'Непал', en: 'Nepal', zh: '尼泊尔', es: 'Nepal', aliases: ['непал', 'nepal'] },
  MN: { ru: 'Монголия', en: 'Mongolia', zh: '蒙古', es: 'Mongolia', aliases: ['монголия', 'mongolia'] },
  KH: { ru: 'Камбоджа', en: 'Cambodia', zh: '柬埔寨', es: 'Camboya', aliases: ['камбоджа', 'cambodia'] },
  LA: { ru: 'Лаос', en: 'Laos', zh: '老挝', es: 'Laos', aliases: ['лаос', 'laos'] },
  MM: { ru: 'Мьянма', en: 'Myanmar', zh: '缅甸', es: 'Myanmar', aliases: ['мьянма', 'myanmar'] },
  PE: { ru: 'Перу', en: 'Peru', zh: '秘鲁', es: 'Perú', aliases: ['перу', 'lima', 'peru'] },
  EC: { ru: 'Эквадор', en: 'Ecuador', zh: '厄瓜多尔', es: 'Ecuador', aliases: ['эквадор', 'ecuador'] },
  UY: { ru: 'Уругвай', en: 'Uruguay', zh: '乌拉圭', es: 'Uruguay', aliases: ['уругвай', 'uruguay'] },
  CR: { ru: 'Коста-Рика', en: 'Costa Rica', zh: '哥斯达黎加', es: 'Costa Rica', aliases: ['коста-рика', 'costa rica'] },
  PA: { ru: 'Панама', en: 'Panama', zh: '巴拿马', es: 'Panamá', aliases: ['панама', 'panama'] },
  MA: { ru: 'Марокко', en: 'Morocco', zh: '摩洛哥', es: 'Marruecos', aliases: ['марокко', 'morocco'] },
  TN: { ru: 'Тунис', en: 'Tunisia', zh: '突尼斯', es: 'Túnez', aliases: ['тунис', 'tunisia'] },
  MT: { ru: 'Мальта', en: 'Malta', zh: '马耳他', es: 'Malta', aliases: ['мальта', 'malta', 'mlt'] },
  BA: { ru: 'Босния и Герцеговина', en: 'Bosnia', zh: '波黑', es: 'Bosnia', aliases: ['босния', 'bosnia'] }
}

const CODE_REMAP: Record<string, string> = {
  UK: 'GB',
  EN: 'GB',
  GB: 'GB',
  RU: 'RU',
  US: 'US',
  EU: 'EU'
}

const SKIP_LOWER_WORDS = new Set(['in', 'to', 'on', 'or', 'as', 'is', 'it', 'no', 'me', 'my', 'by', 'at', 'be', 'am', 'la', 'id', 'co', 'al'])

const PRIORITY_PREFIX_CODES = [
  'EU', 'RU', 'US', 'EN', 'UK', 'GB', 'DE', 'NL', 'PL', 'FI', 'SE', 'FR', 'TR', 'KZ',
  'BY', 'UA', 'CH', 'IT', 'ES', 'PT', 'AT', 'BE', 'CZ', 'RO', 'BG', 'HU', 'SK', 'SI',
  'HR', 'RS', 'DK', 'NO', 'IS', 'IE', 'EE', 'LV', 'LT', 'LU', 'MT', 'CY', 'GR', 'AE',
  'IL', 'SG', 'JP', 'KR', 'HK', 'TW', 'CN', 'IN', 'CA', 'BR', 'MX', 'AR', 'AU', 'NZ',
  'AM', 'GE', 'AZ', 'MD', 'UZ', 'KG', 'TH', 'VN', 'ID', 'MY', 'PH', 'ZA'
]

export function codeToFlag(code: string): string {
  const cc = code.toUpperCase()
  if (!/^[A-Z]{2}$/.test(cc)) return '🌐'
  const base = 0x1f1e6
  return String.fromCodePoint(base + cc.charCodeAt(0) - 65, base + cc.charCodeAt(1) - 65)
}

export function getCountryName(code: string, lang: Locale): string {
  const cc = code.toUpperCase()
  const entry = COUNTRIES[cc]
  if (!entry) return cc || '—'
  return entry[lang] || entry.en
}

export function doesCountryMatchClaim(claimedCode: string, actualCode: string): boolean {
  const claimed = claimedCode.toUpperCase()
  const actual = actualCode.toUpperCase()
  if (!claimed || !actual) return false
  if (claimed === 'EU') {
    return isEuMember(actual)
  }
  return claimed === actual
}

export function extractClaimedCountry(tag: string): { code: string; source: 'flag' | 'code' | 'name' | 'none' } {
  if (!tag) return { code: '', source: 'none' }

  const flagMatch = tag.match(/[\u{1F1E6}-\u{1F1FF}]{2}/u)
  if (flagMatch) {
    const chars = Array.from(flagMatch[0])
    const a = chars[0].codePointAt(0)! - 0x1f1e6
    const b = chars[1].codePointAt(0)! - 0x1f1e6
    const rawCode = String.fromCharCode(65 + a, 65 + b)
    if (rawCode === 'EU' || /^[A-Z]{2}$/.test(rawCode)) {
      return { code: rawCode, source: 'flag' }
    }
  }

  const lower = tag.toLowerCase()

  const aliasEntries: Array<{ code: string; alias: string }> = []
  for (const [code, meta] of Object.entries(COUNTRIES)) {
    const all = [meta.ru.toLowerCase(), meta.en.toLowerCase(), meta.zh.toLowerCase(), meta.es.toLowerCase(), ...meta.aliases]
    for (const alias of all) {
      if (alias.length >= 3 || alias === 'рф' || alias === 'ес' || alias === 'uk') {
        aliasEntries.push({ code, alias })
      }
    }
  }
  aliasEntries.sort((a, b) => b.alias.length - a.alias.length)

  for (const { code, alias } of aliasEntries) {
    if (/^[a-z0-9\s-]+$/i.test(alias)) {
      const rx = new RegExp(`(^|[^a-zа-яё])${escapeRegex(alias)}([^a-zа-яё]|$)`, 'i')
      if (rx.test(lower)) {
        return { code, source: 'name' }
      }
    } else if (alias.length === 2) {
      const rx = new RegExp(`(^|[^a-zа-яё])${escapeRegex(alias)}([^a-zа-яё]|$)`, 'i')
      if (rx.test(lower)) {
        return { code, source: 'name' }
      }
    } else if (lower.includes(alias)) {
      return { code, source: 'name' }
    }
  }

  const normalizedTag = tag.replace(/[_|[\]()•·/:#]+/g, ' ').replace(/\s+/g, ' ').trim()
  const prefixMatch = normalizedTag.match(/^([A-Za-z]{2})(?:$|[\s\-0-9.,])/)
  if (prefixMatch) {
    const raw = prefixMatch[1]
    const upper = raw.toUpperCase()
    const mapped = CODE_REMAP[upper] || upper
    if (COUNTRIES[mapped] && !(raw === raw.toLowerCase() && SKIP_LOWER_WORDS.has(raw))) {
      return { code: mapped, source: 'code' }
    }
  }

  const tokens = normalizedTag.split(/[\s\-.,]+/).filter(Boolean)
  for (const tok of tokens) {
    const stripped = tok.replace(/\d+$/g, '')
    if (stripped.length !== 2) continue
    const upper = stripped.toUpperCase()
    const mapped = CODE_REMAP[upper] || upper
    if (!COUNTRIES[mapped]) continue
    if (stripped === stripped.toLowerCase() && SKIP_LOWER_WORDS.has(stripped)) continue
    if (PRIORITY_PREFIX_CODES.includes(upper) || stripped === upper) {
      return { code: mapped, source: 'code' }
    }
  }

  const upperScan = tag.match(/(?:^|[^A-Za-z])(EU|RU|US|EN|UK|GB|DE|NL|PL|FI|SE|FR|TR|KZ|BY|UA|CH|IT|ES|PT|CZ|RO|BG|HU|SK|SI|HR|RS|DK|NO|IS|IE|EE|LV|LT|LU|MT|CY|GR|AE|IL|SG|JP|KR|HK|TW|CN|IN|CA|BR)(?:$|[^A-Za-z])/g)
  if (upperScan) {
    for (const part of upperScan) {
      const m = part.match(/[A-Za-z]{2}/)
      if (!m) continue
      const mapped = CODE_REMAP[m[0].toUpperCase()] || m[0].toUpperCase()
      if (COUNTRIES[mapped]) {
        return { code: mapped, source: 'code' }
      }
    }
  }

  return { code: '', source: 'none' }
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
