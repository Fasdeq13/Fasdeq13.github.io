<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, computed } from 'vue'
import type { ProgressState } from '../types'
import { useI18n } from '../i18n'

const props = defineProps<{ progress: ProgressState }>()
const { t } = useI18n()

const shapes = [
  'M50 8C73.2 8 92 26.8 92 50C92 73.2 73.2 92 50 92C26.8 92 8 73.2 8 50C8 26.8 26.8 8 50 8Z',
  'M50 10C66 10 74 14 82 22C90 30 90 38 90 50C90 62 90 70 82 78C74 86 66 90 50 90C34 90 26 86 18 78C10 70 10 62 10 50C10 38 10 30 18 22C26 14 34 10 50 10Z',
  'M50 4C62 4 66 16 78 22C90 28 96 38 90 50C84 62 96 72 78 78C66 84 62 96 50 96C38 96 34 84 22 78C4 72 16 62 10 50C4 38 10 28 22 22C34 16 38 4 50 4Z',
  'M50 6C64 6 68 20 82 22C96 24 94 38 94 50C94 62 96 76 82 78C68 80 64 94 50 94C36 94 32 80 18 78C4 76 6 62 6 50C6 38 4 24 18 22C32 20 36 6 50 6Z',
  'M50 8C70 8 92 18 92 50C92 82 70 92 50 92C30 92 8 82 8 50C8 18 30 8 50 8Z',
  'M50 5C59 5 64 17 73 19C82 21 89 14 93 23C97 32 88 41 90 50C92 59 97 68 93 77C89 86 82 79 73 81C64 83 59 95 50 95C41 95 36 83 27 81C18 79 11 86 7 77C3 68 12 59 10 50C8 41 3 32 7 23C11 14 18 21 27 19C36 17 41 5 50 5Z'
]

const shapeIndex = ref(0)
let timer: number | undefined

onMounted(() => {
  timer = window.setInterval(() => {
    shapeIndex.value = (shapeIndex.value + 1) % shapes.length
  }, 620)
})

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer)
})

const phaseLabel = computed(() => {
  switch (props.progress.phase) {
    case 'fetching': return t('phaseFetching')
    case 'decoding': return t('phaseDecoding')
    case 'parsing': return t('phaseParsing')
    case 'resolving': return t('phaseResolving')
    case 'geo': return t('phaseGeo')
    case 'scoring': return t('phaseScoring')
    default: return t('analyzing')
  }
})

const currentPath = computed(() => shapes[shapeIndex.value])
</script>

<template>
  <div class="m3-loader-card">
    <div class="m3-contained-indicator">
      <div class="m3-orbit-ring"></div>
      <div class="m3-shape-spin">
        <svg viewBox="0 0 100 100" class="m3-morph-svg">
          <path :d="currentPath" class="m3-morph-path" />
        </svg>
      </div>
    </div>

    <div class="m3-loader-info">
      <div class="m3-loader-top">
        <span class="m3-phase-pill">{{ phaseLabel }}</span>
        <span class="m3-pct">{{ progress.percent }}%</span>
      </div>
      <div class="m3-wavy-track">
        <div class="m3-wavy-fill" :style="{ width: `${Math.max(8, progress.percent)}%` }"></div>
      </div>
      <div v-if="progress.totalCount > 0" class="m3-loader-count">
        {{ progress.doneCount }} / {{ progress.totalCount }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.m3-loader-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  padding: 36px 24px;
  border-radius: var(--md-shape-xl);
  background: var(--md-sys-color-surface-container-low);
  box-shadow: var(--shadow-soft);
  border: 1px solid var(--md-sys-color-outline-variant);
}

.m3-contained-indicator {
  position: relative;
  width: 96px;
  height: 96px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: var(--md-sys-color-primary-container);
  box-shadow: 0 12px 28px -10px rgba(79, 55, 201, 0.35);
}

.m3-orbit-ring {
  position: absolute;
  inset: -6px;
  border-radius: 50%;
  border: 3px dashed var(--md-sys-color-primary);
  opacity: 0.32;
  animation: orbitSpin 8s linear infinite;
}

.m3-shape-spin {
  width: 58px;
  height: 58px;
  display: grid;
  place-items: center;
  animation: slowSpin 3.8s linear infinite;
}

.m3-morph-svg {
  width: 100%;
  height: 100%;
  overflow: visible;
}

.m3-morph-path {
  fill: var(--md-sys-color-primary);
  transition: d 0.56s var(--md-motion-spring-default);
}

.m3-loader-info {
  width: 100%;
  max-width: 360px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.m3-loader-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.m3-phase-pill {
  padding: 6px 14px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-size: 0.88rem;
  font-weight: 700;
}

.m3-pct {
  font-size: 0.95rem;
  font-weight: 800;
  color: var(--md-sys-color-primary);
  font-variant-numeric: tabular-nums;
}

.m3-wavy-track {
  position: relative;
  height: 10px;
  width: 100%;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-surface-container-highest);
  overflow: hidden;
}

.m3-wavy-fill {
  height: 100%;
  border-radius: var(--md-shape-full);
  background: linear-gradient(90deg, var(--md-sys-color-primary), var(--md-sys-color-tertiary));
  transition: width 0.35s var(--md-motion-spring-default);
}

.m3-loader-count {
  text-align: center;
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--md-sys-color-on-surface-variant);
  font-variant-numeric: tabular-nums;
}

@keyframes slowSpin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes orbitSpin {
  from { transform: rotate(360deg); }
  to { transform: rotate(0deg); }
}
</style>
