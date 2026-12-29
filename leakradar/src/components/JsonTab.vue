<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { AnalysisReport } from '../types'
import { useI18n } from '../i18n'

const props = defineProps<{ report: AnalysisReport }>()
const emit = defineEmits<{ (e: 'toast', msg: string): void }>()
const { t } = useI18n()

const viewMode = ref<'normalized' | 'original' | 'report'>('normalized')
const pretty = ref(true)
const search = ref('')
const page = ref(0)
const PAGE_SIZE = 220

const fullText = computed(() => {
  if (viewMode.value === 'original') {
    return props.report.originalText || ''
  }
  if (viewMode.value === 'report') {
    const summary = {
      score: props.report.score,
      tier: props.report.tier,
      format: props.report.format,
      totalServers: props.report.totalServers,
      matchedCount: props.report.matchedCount,
      mismatchCount: props.report.mismatchCount,
      redirectCount: props.report.redirectCount,
      uniqueIpCount: props.report.uniqueIpCount,
      realCountries: props.report.realCountries,
      claimedCountries: props.report.claimedCountries,
      protocols: props.report.protocols,
      duplicateClusters: props.report.duplicateClusters,
      anatomy: props.report.anatomy,
      balancers: props.report.balancers,
      meta: props.report.meta
    }
    return pretty.value ? JSON.stringify(summary, null, 2) : JSON.stringify(summary)
  }
  return pretty.value ? JSON.stringify(props.report.normalizedJson, null, 2) : JSON.stringify(props.report.normalizedJson)
})

const lines = computed(() => fullText.value.split('\n'))

const filteredLines = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return lines.value
  return lines.value.filter((l) => l.toLowerCase().includes(q))
})

watch([viewMode, pretty, search], () => {
  page.value = 0
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredLines.value.length / PAGE_SIZE)))

const visibleLines = computed(() => {
  const start = page.value * PAGE_SIZE
  return filteredLines.value.slice(start, start + PAGE_SIZE)
})

const visibleOffset = computed(() => page.value * PAGE_SIZE + 1)

function tokenize(line: string): Array<{ cls: string; text: string }> {
  if (viewMode.value === 'original' && !line.trimStart().startsWith('{') && !line.trimStart().startsWith('"')) {
    return [{ cls: 'plain', text: line }]
  }
  const m = line.match(/^(\s*)("[^"]*")(\s*:\s*)(.*)$/)
  if (m) {
    return [
      { cls: 'plain', text: m[1] },
      { cls: 'key', text: m[2] },
      { cls: 'punct', text: m[3] },
      ...colorValue(m[4])
    ]
  }
  return colorValue(line)
}

function colorValue(val: string): Array<{ cls: string; text: string }> {
  const trimmed = val.trim()
  if (trimmed.startsWith('"')) return [{ cls: 'str', text: val }]
  if (/^(true|false|null),?$/.test(trimmed)) return [{ cls: 'bool', text: val }]
  if (/^-?\d+(\.\d+)?,?$/.test(trimmed)) return [{ cls: 'num', text: val }]
  return [{ cls: 'plain', text: val }]
}

async function copyAll() {
  try {
    await navigator.clipboard.writeText(fullText.value)
    emit('toast', t('copied'))
  } catch {
    const ta = document.createElement('textarea')
    ta.value = fullText.value
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
    emit('toast', t('copied'))
  }
}

function downloadJson() {
  const isYaml = viewMode.value === 'original' && props.report.format === 'mihomo'
  const ext = isYaml ? 'yaml' : viewMode.value === 'original' && props.report.format === 'uri-list' ? 'txt' : 'json'
  const blob = new Blob([fullText.value], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `leakradar-${viewMode.value}.${ext}`
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <section class="json-wrap">
    <div class="json-toolbar">
      <div class="seg-group">
        <button
          type="button"
          class="seg-btn"
          :class="{ active: viewMode === 'normalized' }"
          @click="viewMode = 'normalized'"
        >
          {{ t('jsonNormalized') }}
        </button>
        <button
          type="button"
          class="seg-btn"
          :class="{ active: viewMode === 'original' }"
          @click="viewMode = 'original'"
        >
          {{ t('jsonOriginal') }}
        </button>
        <button
          type="button"
          class="seg-btn"
          :class="{ active: viewMode === 'report' }"
          @click="viewMode = 'report'"
        >
          {{ t('jsonReport') }}
        </button>
      </div>

      <div class="json-actions">
        <button
          v-if="viewMode !== 'original'"
          type="button"
          class="pill-btn tonal"
          @click="pretty = !pretty"
        >
          {{ pretty ? t('pretty') : t('compact') }}
        </button>
        <button type="button" class="pill-btn primary" @click="copyAll">{{ t('copyJson') }}</button>
        <button type="button" class="pill-btn outlined" @click="downloadJson">{{ t('downloadJson') }}</button>
      </div>
    </div>

    <div class="json-meta-bar">
      <input
        v-model="search"
        type="search"
        class="search-input"
        :placeholder="t('searchJson')"
      />
      <div class="pager">
        <span class="meta-chip">{{ filteredLines.length }} {{ t('lines') }}</span>
        <template v-if="totalPages > 1">
          <button type="button" class="page-btn" :disabled="page <= 0" @click="page--">‹</button>
          <span class="page-info">{{ page + 1 }} / {{ totalPages }}</span>
          <button type="button" class="page-btn" :disabled="page >= totalPages - 1" @click="page++">›</button>
        </template>
      </div>
    </div>

    <div class="code-box">
      <div
        v-for="(line, idx) in visibleLines"
        :key="idx"
        class="code-line"
      >
        <span class="ln">{{ visibleOffset + idx }}</span>
        <span class="code-text">
          <span v-for="(tok, ti) in tokenize(line)" :key="ti" :class="tok.cls">{{ tok.text }}</span>
        </span>
      </div>
      <div v-if="!visibleLines.length" class="empty-code">{{ t('noResults') }}</div>
    </div>
  </section>
</template>

<style scoped>
.json-wrap {
  padding: 20px;
  border-radius: var(--md-shape-xl);
  background: var(--md-sys-color-surface-container-low);
  border: 1px solid var(--md-sys-color-outline-variant);
  box-shadow: var(--shadow-soft);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.json-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.seg-group {
  display: inline-flex;
  padding: 4px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-surface-container-highest);
  gap: 3px;
  flex-wrap: wrap;
}

.seg-btn {
  padding: 8px 14px;
  border-radius: var(--md-shape-full);
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--md-sys-color-on-surface-variant);
  transition: all 0.2s var(--md-motion-spring-fast);
}

.seg-btn.active {
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
}

.json-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pill-btn {
  height: 38px;
  padding: 0 15px;
  border-radius: var(--md-shape-full);
  font-size: 0.82rem;
  font-weight: 700;
  transition: transform 0.2s var(--md-motion-spring-fast);
}

.pill-btn:active {
  transform: scale(0.95);
}

.pill-btn.primary { background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); }
.pill-btn.tonal { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.pill-btn.outlined { border: 1.5px solid var(--md-sys-color-outline); color: var(--md-sys-color-on-surface); }

.json-meta-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.search-input {
  height: 38px;
  min-width: 200px;
  flex: 1;
  max-width: 340px;
  padding: 0 14px;
  border-radius: var(--md-shape-full);
  border: 1.5px solid var(--md-sys-color-outline-variant);
  background: var(--md-sys-color-surface-container-lowest);
  font-size: 0.84rem;
  font-weight: 600;
}

.pager {
  display: flex;
  align-items: center;
  gap: 8px;
}

.meta-chip {
  padding: 5px 12px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-surface-container-highest);
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--md-sys-color-on-surface-variant);
  font-variant-numeric: tabular-nums;
}

.page-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
  font-size: 1.15rem;
  font-weight: 800;
  display: grid;
  place-items: center;
}

.page-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.page-info {
  font-size: 0.8rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.code-box {
  max-height: 580px;
  overflow: auto;
  border-radius: var(--md-shape-lg);
  background: var(--md-sys-color-surface-container-lowest);
  border: 1px solid var(--md-sys-color-outline-variant);
  padding: 14px 12px;
  font-family: var(--font-mono);
  font-size: 0.78rem;
  line-height: 1.55;
  -webkit-overflow-scrolling: touch;
}

.code-line {
  display: flex;
  gap: 12px;
  white-space: pre;
}

.ln {
  min-width: 40px;
  text-align: right;
  color: var(--md-sys-color-outline);
  user-select: none;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.key { color: var(--md-sys-color-primary); font-weight: 600; }
.str { color: var(--md-sys-color-tertiary); }
.num { color: var(--md-sys-color-warning); font-weight: 600; }
.bool { color: var(--md-sys-color-error); font-weight: 700; }
.punct { color: var(--md-sys-color-on-surface-variant); }
.plain { color: var(--md-sys-color-on-surface); }

.empty-code {
  text-align: center;
  padding: 24px;
  color: var(--md-sys-color-on-surface-variant);
  font-family: var(--font-sans);
  font-weight: 600;
}

@media (max-width: 640px) {
  .json-wrap {
    padding: 16px 12px;
  }
  .search-input {
    max-width: none;
    width: 100%;
  }
}
</style>
