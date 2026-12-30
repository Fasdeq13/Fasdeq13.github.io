<script setup lang="ts">
import { computed, ref } from 'vue'
import type { HwidConfig, OptionsConfig, OsType } from '../types'
import { OS_VERSIONS, generateHwidConfig, generateUserAgent, getDevicesForOs, randomHex } from '../data/devices'
import { useI18n } from '../i18n'

const props = defineProps<{
  open: boolean
  hwid: HwidConfig
  options: OptionsConfig
}>()

const emit = defineEmits<{
  (e: 'update:hwid', v: HwidConfig): void
  (e: 'update:options', v: OptionsConfig): void
  (e: 'toast', msg: string): void
}>()

const { t } = useI18n()
const deviceQuery = ref('')

const deviceList = computed(() => {
  const all = getDevicesForOs(props.hwid.os)
  const q = deviceQuery.value.trim().toLowerCase()
  if (!q) return all
  const filtered = all.filter((d) => d.toLowerCase().includes(q))
  return filtered.length ? filtered : all
})

const osVersions = computed(() => OS_VERSIONS[props.hwid.os])

function updateHwid(patch: Partial<HwidConfig>) {
  emit('update:hwid', { ...props.hwid, ...patch })
}

function updateOptions(patch: Partial<OptionsConfig>) {
  emit('update:options', { ...props.options, ...patch })
}

function switchOs(os: OsType) {
  const fresh = generateHwidConfig(os)
  updateHwid({
    os,
    osVersion: fresh.osVersion,
    deviceModel: fresh.deviceModel,
    hwid: fresh.hwid
  })
  deviceQuery.value = ''
}

function randomizeAll() {
  const fresh = generateHwidConfig()
  if (props.hwid.uaMode === 'custom') {
    fresh.userAgent = props.hwid.userAgent
    fresh.uaMode = 'custom'
  }
  emit('update:hwid', fresh)
  emit('toast', `${fresh.os} ${fresh.osVersion} · ${fresh.deviceModel}`)
}

function randomizeOnlyHwid() {
  const next = props.hwid.os === 'iOS'
    ? `${randomHex(8)}-${randomHex(4)}-${randomHex(4)}-${randomHex(4)}-${randomHex(12)}`
    : randomHex(16)
  updateHwid({ hwid: next })
}

function randomizeUa() {
  updateHwid({ userAgent: generateUserAgent(), uaMode: 'auto' })
}

function setUaMode(mode: 'auto' | 'custom') {
  if (mode === 'auto') {
    updateHwid({ uaMode: 'auto', userAgent: generateUserAgent() })
  } else {
    updateHwid({ uaMode: 'custom' })
  }
}
</script>

<template>
  <transition name="drawer">
    <div v-show="open" class="adv-panel">
      <div class="hwid-card" :class="{ muted: options.disableHwid }">
        <div class="hwid-head">
          <div class="hwid-title-wrap">
            <span class="badge-chip">{{ t('hwidLabel') }}</span>
          </div>
          <div class="hwid-head-actions">
            <button type="button" class="pill-btn tonal" @click="randomizeAll">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                <path d="M16 16h5v5" />
              </svg>
              <span>{{ t('regenerate') }}</span>
            </button>
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">{{ t('hwidLabel') }}</label>
          <div class="input-with-btn">
            <input
              :value="hwid.hwid"
              type="text"
              class="m3-input mono"
              spellcheck="false"
              @input="updateHwid({ hwid: ($event.target as HTMLInputElement).value })"
            />
            <button type="button" class="icon-pill" :title="t('resetHwid')" @click="randomizeOnlyHwid">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="16 3 21 3 21 8" />
                <line x1="4" y1="20" x2="21" y2="3" />
                <polyline points="21 16 21 21 16 21" />
                <line x1="15" y1="15" x2="21" y2="21" />
                <line x1="4" y1="4" x2="9" y2="9" />
              </svg>
            </button>
          </div>
        </div>

        <div class="grid-two">
          <div class="field-group">
            <label class="field-label">{{ t('osLabel') }}</label>
            <div class="segmented">
              <button
                type="button"
                class="seg-btn"
                :class="{ active: hwid.os === 'Android' }"
                @click="switchOs('Android')"
              >
                Android
              </button>
              <button
                type="button"
                class="seg-btn"
                :class="{ active: hwid.os === 'iOS' }"
                @click="switchOs('iOS')"
              >
                iOS
              </button>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label">{{ t('osVersionLabel') }}</label>
            <div class="segmented four">
              <button
                v-for="ver in osVersions"
                :key="ver"
                type="button"
                class="seg-btn"
                :class="{ active: hwid.osVersion === ver }"
                @click="updateHwid({ osVersion: ver })"
              >
                {{ ver }}
              </button>
            </div>
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">{{ t('deviceModelLabel') }}</label>
          <div class="device-row">
            <select
              :value="hwid.deviceModel"
              class="m3-input m3-select"
              @change="updateHwid({ deviceModel: ($event.target as HTMLSelectElement).value })"
            >
              <option v-if="!deviceList.includes(hwid.deviceModel)" :value="hwid.deviceModel">
                {{ hwid.deviceModel }}
              </option>
              <option v-for="d in deviceList" :key="d" :value="d">{{ d }}</option>
            </select>
            <input
              v-model="deviceQuery"
              type="text"
              class="m3-input device-filter"
              :placeholder="t('filterAll')"
            />
          </div>
        </div>

        <div class="field-group">
          <div class="label-row">
            <label class="field-label">{{ t('userAgentLabel') }}</label>
            <div class="mini-seg">
              <button
                type="button"
                :class="{ active: hwid.uaMode === 'auto' }"
                @click="setUaMode('auto')"
              >
                {{ t('uaAuto') }}
              </button>
              <button
                type="button"
                :class="{ active: hwid.uaMode === 'custom' }"
                @click="setUaMode('custom')"
              >
                {{ t('uaCustom') }}
              </button>
            </div>
          </div>
          <div class="input-with-btn">
            <input
              :value="hwid.userAgent"
              type="text"
              class="m3-input mono"
              spellcheck="false"
              @input="updateHwid({ userAgent: ($event.target as HTMLInputElement).value, uaMode: 'custom' })"
            />
            <button type="button" class="icon-pill" :title="t('regenerate')" @click="randomizeUa">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      <div class="toggles-grid">
        <button
          type="button"
          class="toggle-row"
          :class="{ on: options.disableHwid }"
          @click="updateOptions({ disableHwid: !options.disableHwid })"
        >
          <span class="toggle-title">{{ t('disableHwid') }}</span>
          <span class="m3-switch" :class="{ checked: options.disableHwid }">
            <span class="m3-thumb"></span>
          </span>
        </button>

        <button
          type="button"
          class="toggle-row"
          :class="{ on: options.bypassCache }"
          @click="updateOptions({ bypassCache: !options.bypassCache })"
        >
          <span class="toggle-title">{{ t('bypassCache') }}</span>
          <span class="m3-switch" :class="{ checked: options.bypassCache }">
            <span class="m3-thumb"></span>
          </span>
        </button>

        <button
          type="button"
          class="toggle-row"
          :class="{ on: options.useCorsProxy }"
          @click="updateOptions({ useCorsProxy: !options.useCorsProxy })"
        >
          <span class="toggle-title">{{ t('useCorsProxy') }}</span>
          <span class="m3-switch" :class="{ checked: options.useCorsProxy }">
            <span class="m3-thumb"></span>
          </span>
        </button>

        <button
          type="button"
          class="toggle-row"
          :class="{ on: options.tls13Only }"
          @click="updateOptions({ tls13Only: !options.tls13Only })"
        >
          <span class="toggle-title">{{ t('tls13Only') }}</span>
          <span class="m3-switch" :class="{ checked: options.tls13Only }">
            <span class="m3-thumb"></span>
          </span>
        </button>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.adv-panel {
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow: hidden;
}

.hwid-card {
  padding: 18px;
  border-radius: var(--md-shape-lg);
  background: var(--md-sys-color-surface-container);
  border: 1px solid var(--md-sys-color-outline-variant);
  display: flex;
  flex-direction: column;
  gap: 14px;
  transition: opacity 0.25s var(--md-motion-effects), transform 0.25s var(--md-motion-spring-default);
}

.hwid-card.muted {
  opacity: 0.56;
}

.hwid-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.hwid-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}

.badge-chip {
  padding: 5px 12px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
  font-size: 0.82rem;
  font-weight: 800;
  letter-spacing: 0.02em;
}

.count-chip {
  padding: 5px 10px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.76rem;
  font-weight: 700;
}

.pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 16px;
  border-radius: var(--md-shape-full);
  font-size: 0.84rem;
  font-weight: 700;
  transition: transform 0.22s var(--md-motion-spring-fast), background-color 0.2s;
}

.pill-btn.tonal {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}

.pill-btn:active {
  transform: scale(0.95);
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.field-label {
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--md-sys-color-on-surface-variant);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.input-with-btn {
  display: flex;
  gap: 8px;
}

.m3-input {
  width: 100%;
  min-width: 0;
  height: 44px;
  padding: 0 14px;
  border-radius: var(--md-shape-md);
  border: 1.5px solid var(--md-sys-color-outline-variant);
  background: var(--md-sys-color-surface-container-lowest);
  color: var(--md-sys-color-on-surface);
  font-size: 0.9rem;
  font-weight: 600;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.m3-input.mono {
  font-family: var(--font-mono);
  font-size: 0.84rem;
}

.m3-input:focus {
  outline: none;
  border-color: var(--md-sys-color-primary);
  box-shadow: 0 0 0 3px var(--md-sys-color-primary-container);
}

.icon-pill {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: var(--md-shape-md);
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
  transition: transform 0.22s var(--md-motion-spring-fast);
}

.icon-pill:active {
  transform: scale(0.9) rotate(24deg);
}

.grid-two {
  display: grid;
  grid-template-columns: 1fr 1.25fr;
  gap: 12px;
}

.segmented {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 4px;
  padding: 4px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-surface-container-highest);
}

.segmented.four {
  grid-template-columns: repeat(4, 1fr);
}

.seg-btn {
  height: 36px;
  border-radius: var(--md-shape-full);
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--md-sys-color-on-surface-variant);
  transition: all 0.22s var(--md-motion-spring-fast);
}

.seg-btn.active {
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
  box-shadow: 0 4px 12px -4px rgba(79, 55, 201, 0.45);
}

.device-row {
  display: grid;
  grid-template-columns: 1.8fr 1fr;
  gap: 8px;
}

.m3-select {
  cursor: pointer;
}

.mini-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-surface-container-highest);
  gap: 2px;
}

.mini-seg button {
  padding: 4px 11px;
  border-radius: var(--md-shape-full);
  font-size: 0.74rem;
  font-weight: 700;
  color: var(--md-sys-color-on-surface-variant);
  transition: all 0.2s var(--md-motion-spring-fast);
}

.mini-seg button.active {
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
}

.toggles-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 54px;
  padding: 12px 16px;
  border-radius: var(--md-shape-lg);
  background: var(--md-sys-color-surface-container);
  border: 1.5px solid var(--md-sys-color-outline-variant);
  transition: all 0.22s var(--md-motion-spring-fast);
  text-align: left;
}

.toggle-row.on {
  background: var(--md-sys-color-primary-container);
  border-color: var(--md-sys-color-primary);
}

.toggle-row:active {
  transform: scale(0.97);
}

.toggle-title {
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--md-sys-color-on-surface);
}

.toggle-row.on .toggle-title {
  color: var(--md-sys-color-on-primary-container);
}

.m3-switch {
  position: relative;
  width: 48px;
  height: 28px;
  flex-shrink: 0;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-surface-container-highest);
  border: 2px solid var(--md-sys-color-outline);
  transition: all 0.24s var(--md-motion-spring-fast);
}

.m3-switch.checked {
  background: var(--md-sys-color-primary);
  border-color: var(--md-sys-color-primary);
}

.m3-thumb {
  position: absolute;
  top: 50%;
  left: 4px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--md-sys-color-outline);
  transform: translateY(-50%);
  transition: all 0.26s var(--md-motion-spring-fast);
}

.m3-switch.checked .m3-thumb {
  left: 22px;
  width: 20px;
  height: 20px;
  background: var(--md-sys-color-on-primary);
}

.drawer-enter-active,
.drawer-leave-active {
  transition: all 0.34s var(--md-motion-spring-default);
}

.drawer-enter-from,
.drawer-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.98);
}

@media (max-width: 900px) {
  .toggles-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .hwid-card {
    padding: 14px;
  }
  .grid-two,
  .device-row,
  .toggles-grid {
    grid-template-columns: 1fr;
  }
  .segmented.four {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .seg-btn {
    font-size: 0.76rem;
    padding: 0 4px;
  }
  .toggle-title {
    font-size: 0.86rem;
    line-height: 1.2;
  }
}
</style>
