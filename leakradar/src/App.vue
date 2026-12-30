<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import type { AnalysisReport, HwidConfig, OptionsConfig, ProgressState } from './types'
import { generateHwidConfig } from './data/devices'
import { runAnalysis } from './core/analyzer'
import { AppError } from './core/linkDecoder'
import { useI18n } from './i18n'
import ExpressiveBackground from './components/ExpressiveBackground.vue'
import ExpressiveLogo from './components/ExpressiveLogo.vue'
import HwidDrawer from './components/HwidDrawer.vue'
import M3LoadingIndicator from './components/M3LoadingIndicator.vue'
import ReportTab from './components/ReportTab.vue'
import SubscriptionTab from './components/SubscriptionTab.vue'
import JsonTab from './components/JsonTab.vue'

const { t, locale, setLocale, options: localeOptions } = useI18n()

const theme = ref<'light' | 'dark'>('light')
const inputUrl = ref('')
const advOpen = ref(false)
const activeTab = ref<'report' | 'sub' | 'json'>('report')
const isLoading = ref(false)
const errorText = ref('')
const errorBadge = ref('')
const errorOpenUrl = ref('')
const toastMsg = ref('')
const report = ref<AnalysisReport | null>(null)

const hwid = ref<HwidConfig>(generateHwidConfig())
const opts = reactive<OptionsConfig>({
  disableHwid: false,
  bypassCache: false,
  useCorsProxy: true,
  tls13Only: false
})

const progress = reactive<ProgressState>({
  phase: 'idle',
  percent: 0,
  detail: '',
  doneCount: 0,
  totalCount: 0
})

let abortController: AbortController | null = null
let toastTimer: number | undefined

function showToast(msg: string) {
  toastMsg.value = msg
  if (toastTimer) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toastMsg.value = ''
  }, 2400)
}

function applyTheme(next: 'light' | 'dark') {
  theme.value = next
  document.documentElement.setAttribute('data-theme', next)
  localStorage.setItem('lr_theme', next)
}

function toggleTheme() {
  applyTheme(theme.value === 'light' ? 'dark' : 'light')
}

onMounted(() => {
  const savedTheme = localStorage.getItem('lr_theme')
  if (savedTheme === 'light' || savedTheme === 'dark') {
    applyTheme(savedTheme)
  } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    applyTheme('dark')
  } else {
    applyTheme('light')
  }
  document.documentElement.lang = locale.value
})

async function pasteInput() {
  try {
    const text = await navigator.clipboard.readText()
    if (text) inputUrl.value = text.trim()
  } catch {
  }
}

function clearInput() {
  inputUrl.value = ''
  errorText.value = ''
  errorBadge.value = ''
  errorOpenUrl.value = ''
}

function mapError(err: unknown): { text: string; badge: string; openUrl?: string } {
  if (err instanceof AppError) {
    if (err.code === 'ENCRYPTED_HAPP') return { text: t('errorEncryptedHapp'), badge: 'happ://' }
    if (err.code === 'ENCRYPTED_INCY') return { text: t('errorEncryptedIncy'), badge: 'incy://' }
    if (err.code === 'DECRYPT_FAILED') return { text: t('errorDecryptFailed'), badge: '' }
    if (err.code === 'CORS_BLOCKED') {
      return {
        text: t('errorCorsBlocked'),
        badge: '',
        openUrl: err.detail && /^https?:\/\//i.test(err.detail) ? err.detail : ''
      }
    }
    if (err.code === 'SUB_ERROR') {
      const payload = err.detail || ''
      const sep = payload.indexOf('|')
      if (sep > 0) {
        const key = payload.slice(0, sep)
        const detail = payload.slice(sep + 1).trim()
        if (key === 'raw' && detail) return { text: detail, badge: '' }
        if (key === 'errorSubExpired' || key === 'errorSubDeviceLimit' || key === 'errorSubTrafficLimit' || key === 'errorSubBlocked' || key === 'errorSubHwid') {
          const localized = t(key)
          return { text: localized, badge: detail && detail.toLowerCase() !== localized.toLowerCase() && detail.length <= 42 ? detail : '' }
        }
      }
      return { text: payload || t('errorDecryptFailed'), badge: '' }
    }
    if (err.code === 'TLS_ERROR') return { text: t('errorTls'), badge: err.detail || '' }
    if (err.code === 'HTTP_ERROR') {
      const badge = err.detail && err.detail !== String(err.status) ? `${err.status || ''} ${err.detail}`.trim() : (err.status ? String(err.status) : '')
      return { text: t('errorInvalidUrl'), badge }
    }
    if (err.code === 'EMPTY_RESPONSE') return { text: t('errorDecryptFailed'), badge: '' }
    if (err.code === 'NETWORK_ERROR') return { text: t('errorNetwork'), badge: '' }
    return { text: t('errorInvalidUrl'), badge: '' }
  }
  if (err instanceof Error && (err.message === 'PARSE_FAILED' || err.message === 'EMPTY_CONFIG')) {
    return { text: t('errorDecryptFailed'), badge: '' }
  }
  return { text: t('errorInvalidUrl'), badge: '' }
}

async function startAnalyze() {
  const raw = inputUrl.value.trim()
  errorText.value = ''
  errorBadge.value = ''
  errorOpenUrl.value = ''
  if (!raw) {
    errorText.value = t('errorInvalidUrl')
    return
  }

  abortController?.abort()
  abortController = new AbortController()
  isLoading.value = true
  report.value = null
  progress.phase = 'decoding'
  progress.percent = 6
  progress.doneCount = 0
  progress.totalCount = 0

  try {
    const result = await runAnalysis(
      raw,
      hwid.value,
      { ...opts },
      (st) => {
        progress.phase = st.phase
        progress.percent = st.percent
        progress.detail = st.detail
        progress.doneCount = st.doneCount
        progress.totalCount = st.totalCount
      },
      abortController.signal
    )
    report.value = result
    activeTab.value = 'report'
    advOpen.value = false
  } catch (err) {
    const mapped = mapError(err)
    errorText.value = mapped.text
    errorBadge.value = mapped.badge
    errorOpenUrl.value = mapped.openUrl || ''
    progress.phase = 'error'
  } finally {
    isLoading.value = false
  }
}

function resetCheck() {
  report.value = null
  errorText.value = ''
  errorBadge.value = ''
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
</script>

<template>
  <div class="app-shell">
    <ExpressiveBackground />

    <div class="container">
      <header class="topbar">
        <button type="button" class="brand-btn" @click="resetCheck">
          <ExpressiveLogo :size="40" />
          <div class="brand-text">
            <span class="brand-name">{{ t('brand') }}</span>
          </div>
        </button>

        <div class="topbar-controls">
          <div class="lang-switch">
            <button
              v-for="opt in localeOptions"
              :key="opt.code"
              type="button"
              class="lang-btn"
              :class="{ active: locale === opt.code }"
              @click="setLocale(opt.code)"
            >
              {{ opt.short }}
            </button>
          </div>
          <button type="button" class="theme-btn" :aria-label="t('themeToggle')" @click="toggleTheme">
            <svg v-if="theme === 'light'" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
            <svg v-else viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="5" />
              <line x1="12" y1="1" x2="12" y2="3" />
              <line x1="12" y1="21" x2="12" y2="23" />
              <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
              <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
              <line x1="1" y1="12" x2="3" y2="12" />
              <line x1="21" y1="12" x2="23" y2="12" />
              <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
              <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
            </svg>
          </button>
        </div>
      </header>

      <main class="main-content">
        <section class="hero-card" :class="{ compact: Boolean(report) }">
          <div class="hero-heading" v-if="!report">
            <ExpressiveLogo :size="68" />
            <h1 class="hero-title">{{ t('brand') }}</h1>
          </div>

          <form class="input-stack" @submit.prevent="startAnalyze">
            <div class="url-box" :class="{ error: Boolean(errorText) }">
              <textarea
                v-model="inputUrl"
                rows="1"
                class="url-input"
                :placeholder="t('urlPlaceholder')"
                spellcheck="false"
                @keydown.enter.exact.prevent="startAnalyze"
              ></textarea>
              <div class="url-tools">
                <button v-if="inputUrl" type="button" class="tool-icon" :title="t('clear')" @click="clearInput">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
                <button v-else type="button" class="tool-pill" @click="pasteInput">{{ t('paste') }}</button>
              </div>
            </div>

            <p class="slot-notice">{{ t('slotNotice') }}</p>

            <transition name="fade-pop">
              <div v-if="errorText" class="error-banner" role="alert">
                <span class="err-icon">!</span>
                <span class="err-text">{{ errorText }}</span>
                <a
                  v-if="errorOpenUrl"
                  :href="errorOpenUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="err-open"
                >
                  {{ t('openLink') }}
                </a>
                <span v-if="errorBadge" class="err-badge">{{ errorBadge }}</span>
              </div>
            </transition>

            <div class="cta-row">
              <button type="submit" class="analyze-btn" :disabled="isLoading">
                <span>{{ isLoading ? t('analyzing') : t('analyze') }}</span>
                <svg v-if="!isLoading" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </button>

              <button type="button" class="adv-toggle" :class="{ open: advOpen }" @click="advOpen = !advOpen">
                <span>{{ t('advanced') }}</span>
                <span class="adv-icon" :class="{ open: advOpen }">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </span>
              </button>
            </div>
          </form>

          <HwidDrawer
            :open="advOpen"
            :hwid="hwid"
            :options="opts"
            @update:hwid="hwid = $event"
            @update:options="Object.assign(opts, $event)"
            @toast="showToast"
          />
        </section>

        <transition name="fade-pop" mode="out-in">
          <M3LoadingIndicator v-if="isLoading" :progress="progress" />

          <div v-else-if="report" class="results-shell">
            <nav class="tabs-bar" role="tablist">
              <button
                type="button"
                role="tab"
                class="tab-pill"
                :class="{ active: activeTab === 'report' }"
                :aria-selected="activeTab === 'report'"
                @click="activeTab = 'report'"
              >
                {{ t('tabReport') }}
              </button>
              <button
                type="button"
                role="tab"
                class="tab-pill"
                :class="{ active: activeTab === 'sub' }"
                :aria-selected="activeTab === 'sub'"
                @click="activeTab = 'sub'"
              >
                {{ t('tabSub') }}
                <span class="tab-count">{{ report.totalServers }}</span>
              </button>
              <button
                type="button"
                role="tab"
                class="tab-pill"
                :class="{ active: activeTab === 'json' }"
                :aria-selected="activeTab === 'json'"
                @click="activeTab = 'json'"
              >
                {{ t('tabJson') }}
              </button>
            </nav>

            <transition name="tab-switch" mode="out-in">
              <ReportTab v-if="activeTab === 'report'" :key="report.id + '-r'" :report="report" @toast="showToast" />
              <SubscriptionTab v-else-if="activeTab === 'sub'" :key="report.id + '-s'" :report="report" @toast="showToast" />
              <JsonTab v-else :key="report.id + '-j'" :report="report" @toast="showToast" />
            </transition>
          </div>
        </transition>
      </main>
    </div>

    <transition name="toast-pop">
      <div v-if="toastMsg" class="toast">{{ toastMsg }}</div>
    </transition>
  </div>
</template>

<style scoped>
.app-shell {
  position: relative;
  min-height: 100dvh;
  padding-bottom: max(48px, env(safe-area-inset-bottom));
}

.container {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding: max(14px, env(safe-area-inset-top)) 16px 24px;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 20px;
}

.brand-btn {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 6px 12px 6px 6px;
  border-radius: var(--md-shape-full);
  background: color-mix(in srgb, var(--md-sys-color-surface-container-low) 84%, transparent);
  backdrop-filter: blur(12px);
  border: 1px solid var(--md-sys-color-outline-variant);
  transition: transform 0.22s var(--md-motion-spring-fast);
}

.brand-btn:active {
  transform: scale(0.96);
}

.brand-text {
  display: flex;
  flex-direction: column;
  text-align: left;
}

.brand-name {
  font-size: 1.05rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.1;
}

.brand-sub {
  font-size: 0.7rem;
  font-weight: 700;
  color: var(--md-sys-color-on-surface-variant);
  letter-spacing: 0.03em;
}

.topbar-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.lang-switch {
  display: inline-flex;
  padding: 3px;
  border-radius: var(--md-shape-full);
  background: color-mix(in srgb, var(--md-sys-color-surface-container-low) 86%, transparent);
  backdrop-filter: blur(12px);
  border: 1px solid var(--md-sys-color-outline-variant);
  gap: 2px;
}

.lang-btn {
  height: 32px;
  padding: 0 11px;
  border-radius: var(--md-shape-full);
  font-size: 0.76rem;
  font-weight: 800;
  color: var(--md-sys-color-on-surface-variant);
  transition: all 0.22s var(--md-motion-spring-fast);
}

.lang-btn.active {
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
}

.theme-btn {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: color-mix(in srgb, var(--md-sys-color-surface-container-low) 86%, transparent);
  backdrop-filter: blur(12px);
  border: 1px solid var(--md-sys-color-outline-variant);
  color: var(--md-sys-color-on-surface);
  transition: transform 0.22s var(--md-motion-spring-fast);
}

.theme-btn:active {
  transform: scale(0.9) rotate(18deg);
}

.main-content {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.hero-card {
  padding: 36px 28px 28px;
  border-radius: var(--md-shape-xl);
  background: color-mix(in srgb, var(--md-sys-color-surface-container-low) 90%, transparent);
  backdrop-filter: blur(18px);
  border: 1px solid var(--md-sys-color-outline-variant);
  box-shadow: var(--shadow-soft);
  transition: padding 0.35s var(--md-motion-spring-default);
}

.hero-card.compact {
  padding: 20px 22px;
}

.hero-heading {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  margin-bottom: 24px;
}

.hero-title {
  margin: 0;
  font-size: clamp(2.1rem, 6vw, 3.2rem);
  font-weight: 800;
  letter-spacing: -0.04em;
  line-height: 1;
  background: linear-gradient(125deg, var(--md-sys-color-primary), var(--md-sys-color-tertiary));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.input-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.url-box {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px 8px 18px;
  border-radius: var(--md-shape-xl);
  background: var(--md-sys-color-surface-container-lowest);
  border: 2px solid var(--md-sys-color-outline-variant);
  transition: border-color 0.2s, box-shadow 0.2s;
}

.url-box:focus-within {
  border-color: var(--md-sys-color-primary);
  box-shadow: 0 0 0 4px var(--md-sys-color-primary-container);
}

.url-box.error {
  border-color: var(--md-sys-color-error);
  box-shadow: 0 0 0 4px var(--md-sys-color-error-container);
}

.url-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  resize: none;
  font-size: 0.96rem;
  font-weight: 600;
  line-height: 1.5;
  padding: 10px 0;
  max-height: 120px;
}

.url-input:focus {
  outline: none;
}

.url-tools {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.tool-pill {
  height: 38px;
  padding: 0 14px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-size: 0.82rem;
  font-weight: 700;
}

.tool-icon {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
}

.slot-notice {
  margin: 0;
  padding: 0 6px;
  text-align: center;
  font-size: 0.86rem;
  font-weight: 600;
  color: var(--md-sys-color-on-surface-variant);
}

.error-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-radius: var(--md-shape-lg);
  background: var(--md-sys-color-error-container);
  color: var(--md-sys-color-on-error-container);
  font-weight: 700;
  font-size: 0.9rem;
}

.err-icon {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--md-sys-color-error);
  color: var(--md-sys-color-on-error);
  display: grid;
  place-items: center;
  font-weight: 800;
  flex-shrink: 0;
}

.err-text {
  flex: 1;
}

.err-open {
  padding: 5px 12px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-error);
  color: var(--md-sys-color-on-error);
  font-size: 0.78rem;
  font-weight: 800;
  text-decoration: none;
  flex-shrink: 0;
}

.err-badge {
  padding: 3px 10px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-error);
  color: var(--md-sys-color-on-error);
  font-family: var(--font-mono);
  font-size: 0.78rem;
  font-weight: 700;
}

.cta-row {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 4px;
}

.analyze-btn {
  height: 56px;
  min-width: 220px;
  padding: 0 32px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
  font-size: 1.02rem;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  box-shadow: 0 12px 28px -10px rgba(79, 55, 201, 0.55);
  transition: transform 0.2s var(--md-motion-spring-fast), box-shadow 0.2s;
}

.analyze-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 16px 34px -10px rgba(79, 55, 201, 0.65);
}

.analyze-btn:active:not(:disabled) {
  transform: scale(0.965);
}

.analyze-btn:disabled {
  opacity: 0.65;
  cursor: wait;
}

.adv-toggle {
  height: 56px;
  padding: 0 22px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-size: 0.94rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  transition: transform 0.22s var(--md-motion-spring-fast), background-color 0.2s;
}

.adv-toggle.open {
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
}

.adv-toggle:active {
  transform: scale(0.96);
}

.adv-icon {
  display: grid;
  place-items: center;
  transition: transform 0.28s var(--md-motion-spring-fast);
}

.adv-icon.open {
  transform: rotate(180deg);
}

.results-shell {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.tabs-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  padding: 6px;
  border-radius: var(--md-shape-full);
  background: color-mix(in srgb, var(--md-sys-color-surface-container-low) 90%, transparent);
  backdrop-filter: blur(14px);
  border: 1px solid var(--md-sys-color-outline-variant);
  box-shadow: var(--shadow-soft);
}

.tab-pill {
  height: 46px;
  padding: 0 12px;
  border-radius: var(--md-shape-full);
  font-size: 0.9rem;
  font-weight: 800;
  color: var(--md-sys-color-on-surface-variant);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  white-space: nowrap;
  transition: all 0.26s var(--md-motion-spring-fast);
}

.tab-pill.active {
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
  box-shadow: 0 8px 20px -8px rgba(79, 55, 201, 0.55);
}

.tab-count {
  padding: 2px 8px;
  border-radius: var(--md-shape-full);
  background: color-mix(in srgb, currentColor 16%, transparent);
  font-size: 0.72rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.toast {
  position: fixed;
  left: 50%;
  bottom: max(24px, env(safe-area-inset-bottom));
  transform: translateX(-50%);
  z-index: 60;
  padding: 12px 22px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-on-surface);
  color: var(--md-sys-color-surface);
  font-size: 0.88rem;
  font-weight: 700;
  box-shadow: var(--shadow-lift);
  white-space: nowrap;
  max-width: calc(100vw - 32px);
  overflow: hidden;
  text-overflow: ellipsis;
}

.fade-pop-enter-active,
.fade-pop-leave-active,
.tab-switch-enter-active,
.tab-switch-leave-active {
  transition: all 0.28s var(--md-motion-spring-default);
}

.fade-pop-enter-from,
.fade-pop-leave-to,
.tab-switch-enter-from,
.tab-switch-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.985);
}

.toast-pop-enter-active,
.toast-pop-leave-active {
  transition: all 0.25s var(--md-motion-spring-fast);
}

.toast-pop-enter-from,
.toast-pop-leave-to {
  opacity: 0;
  transform: translate(-50%, 16px) scale(0.92);
}

@media (max-width: 640px) {
  .container {
    padding: max(10px, env(safe-area-inset-top)) 10px 20px;
  }
  .topbar {
    gap: 6px;
    margin-bottom: 14px;
    flex-wrap: nowrap;
  }
  .brand-btn {
    padding: 4px 10px 4px 4px;
    gap: 8px;
    min-width: 0;
    flex-shrink: 1;
  }
  .brand-name {
    font-size: 0.94rem;
    white-space: nowrap;
  }
  .topbar-controls {
    gap: 6px;
    flex-shrink: 0;
  }
  .lang-switch {
    padding: 2px;
    gap: 1px;
  }
  .lang-btn {
    padding: 0 7px;
    font-size: 0.68rem;
    height: 28px;
  }
  .theme-btn {
    width: 34px;
    height: 34px;
    flex-shrink: 0;
  }
  .hero-card {
    padding: 22px 14px 18px;
    border-radius: var(--md-shape-lg);
  }
  .hero-card.compact {
    padding: 14px 12px;
  }
  .url-box {
    padding: 6px 8px 6px 14px;
    border-radius: var(--md-shape-lg);
  }
  .url-input {
    font-size: 0.88rem;
  }
  .slot-notice {
    font-size: 0.8rem;
    line-height: 1.35;
  }
  .cta-row {
    flex-direction: column;
    align-items: stretch;
  }
  .analyze-btn,
  .adv-toggle {
    width: 100%;
    height: 50px;
  }
  .tabs-bar {
    gap: 3px;
    padding: 4px;
    border-radius: var(--md-shape-lg);
  }
  .tab-pill {
    font-size: 0.72rem;
    line-height: 1.15;
    padding: 6px 4px;
    min-height: 44px;
    height: auto;
    gap: 3px;
    white-space: normal;
    text-align: center;
    overflow-wrap: break-word;
  }
  .tab-count {
    display: none;
  }
}
</style>
