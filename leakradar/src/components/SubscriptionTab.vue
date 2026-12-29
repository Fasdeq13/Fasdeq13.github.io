<script setup lang="ts">
import { computed, ref } from 'vue'
import type { AnalysisReport, BalancerGroup, ServerNode } from '../types'
import { codeToFlag } from '../data/countries'
import { safeBase64Encode } from '../core/linkDecoder'
import { useI18n } from '../i18n'
import VirtualList from './VirtualList.vue'

const props = defineProps<{ report: AnalysisReport }>()
const emit = defineEmits<{ (e: 'toast', msg: string): void }>()
const { t } = useI18n()

const query = ref('')
const protoFilter = ref('ALL')
const selectedBalancerId = ref<string | null>(null)
const drawerOpen = ref(false)
const lastBalancer = ref<BalancerGroup | null>(null)

const serverById = computed(() => {
  const map = new Map<string, ServerNode>()
  for (const s of props.report.servers) map.set(s.id, s)
  return map
})

const protocols = computed(() => ['ALL', ...props.report.protocols.map((p) => p.name)])

const linkNodes = computed(() => {
  const q = query.value.trim().toLowerCase()
  return props.report.servers.filter((s) => {
    if (!s.uri) return false
    if (protoFilter.value !== 'ALL' && s.protocol.toUpperCase() !== protoFilter.value) return false
    if (!q) return true
    return (
      s.tag.toLowerCase().includes(q) ||
      s.host.toLowerCase().includes(q) ||
      s.resolvedIp.toLowerCase().includes(q) ||
      s.protocol.toLowerCase().includes(q) ||
      s.uri.toLowerCase().includes(q)
    )
  })
})

function selectBalancer(bal: BalancerGroup) {
  if (selectedBalancerId.value === bal.id && drawerOpen.value) {
    drawerOpen.value = false
    selectedBalancerId.value = null
    return
  }
  lastBalancer.value = bal
  selectedBalancerId.value = bal.id
  drawerOpen.value = true
}

function closeDrawer() {
  drawerOpen.value = false
  selectedBalancerId.value = null
}

function getBalancerNodes(bal: BalancerGroup | null): ServerNode[] {
  if (!bal) return []
  return bal.memberIds
    .map((id) => serverById.value.get(id))
    .filter((s): s is ServerNode => Boolean(s))
}

const activeBalancerNodes = computed(() => getBalancerNodes(lastBalancer.value))

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    emit('toast', t('copied'))
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
    emit('toast', t('copied'))
  }
}

function copyAll() {
  const list = props.report.servers.map((s) => s.uri).filter(Boolean).join('\n')
  if (list) void copyText(list)
}

function copyFiltered() {
  const list = linkNodes.value.map((s) => s.uri).filter(Boolean).join('\n')
  if (list) void copyText(list)
}

function copyBase64() {
  const list = linkNodes.value.map((s) => s.uri).filter(Boolean).join('\n')
  if (list) void copyText(safeBase64Encode(list))
}

function copyBalancer(bal: BalancerGroup) {
  const nodes = getBalancerNodes(bal)
  const uris = nodes.map((s) => s.uri).filter(Boolean)
  if (uris.length) {
    void copyText(uris.join('\n'))
    return
  }
  if (nodes.length) {
    void copyText(JSON.stringify(nodes.map((n) => n.raw), null, 2))
  }
}

function copyMember(node: ServerNode) {
  void copyText(node.uri || JSON.stringify(node.raw, null, 2))
}

function downloadTxt() {
  const content = linkNodes.value.map((s) => s.uri).filter(Boolean).join('\n')
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'leakradar-subscription.txt'
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div class="sub-wrap">
    <section v-if="report.balancers.length" class="card-block">
      <div class="block-head">
        <h3 class="block-title">{{ t('balancersTitle') }}</h3>
        <span class="pill-count">{{ report.balancers.length }}</span>
      </div>

      <div class="balancer-grid">
        <article
          v-for="bal in report.balancers"
          :key="bal.id"
          class="balancer-card"
          :class="{ selected: selectedBalancerId === bal.id && drawerOpen }"
        >
          <button type="button" class="bal-toggle" @click="selectBalancer(bal)">
            <div class="bal-info">
              <div class="bal-name">{{ bal.tag }}</div>
              <div class="bal-meta">
                <span class="bal-chip source">{{ bal.source.toUpperCase() }}</span>
                <span class="bal-chip">{{ bal.strategy }}</span>
                <span class="bal-chip count">{{ bal.memberIds.length }} {{ t('members') }}</span>
              </div>
            </div>
            <span class="chev" :class="{ open: selectedBalancerId === bal.id && drawerOpen }">⌄</span>
          </button>

          <button
            type="button"
            class="pill-btn primary bal-copy-btn"
            :disabled="!bal.memberIds.length"
            @click.stop="copyBalancer(bal)"
          >
            {{ t('copyGroup') }}
          </button>
        </article>
      </div>

      <div class="drawer-outer" :class="{ open: drawerOpen }">
        <div class="drawer-inner">
          <div v-if="lastBalancer" class="bal-drawer">
            <div class="drawer-head">
              <div class="drawer-title-group">
                <span class="drawer-name">{{ lastBalancer.tag }}</span>
                <span class="bal-chip source">{{ lastBalancer.source.toUpperCase() }}</span>
                <span class="bal-chip count">{{ activeBalancerNodes.length }} {{ t('members') }}</span>
              </div>
              <div class="drawer-actions">
                <button
                  type="button"
                  class="pill-btn primary"
                  :disabled="!activeBalancerNodes.length"
                  @click="copyBalancer(lastBalancer)"
                >
                  {{ t('copyGroup') }}
                </button>
                <button type="button" class="close-btn" aria-label="Close" @click="closeDrawer">×</button>
              </div>
            </div>

            <div v-if="lastBalancer.selector.length" class="selector-strip">
              <span v-for="sel in lastBalancer.selector" :key="sel" class="sel-chip mono">{{ sel }}</span>
            </div>

            <VirtualList
              v-if="activeBalancerNodes.length"
              :items="activeBalancerNodes"
              :item-height="66"
              :height="Math.min(400, activeBalancerNodes.length * 66 + 4)"
            >
              <template #default="{ item }">
                <div class="member-row">
                  <div class="member-main">
                    <span class="member-flag">{{ codeToFlag(item.geo?.countryCode || item.claimedCountry) }}</span>
                    <div class="member-text">
                      <div class="member-tag">{{ item.tag }}</div>
                      <div class="member-sub mono">
                        {{ item.resolvedIp || item.host }}:{{ item.port }} · {{ item.protocol.toUpperCase() }}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    class="mini-copy"
                    @click="copyMember(item)"
                  >
                    {{ item.uri ? t('copy') : 'JSON' }}
                  </button>
                </div>
              </template>
            </VirtualList>
            <div v-else class="empty-muted">{{ t('noResults') }}</div>
          </div>
        </div>
      </div>
    </section>

    <section class="card-block">
      <div class="block-head wrap">
        <h3 class="block-title">{{ t('linksTitle') }} ({{ linkNodes.length }})</h3>
        <input
          v-model="query"
          type="search"
          class="search-input"
          :placeholder="t('searchPlaceholder')"
        />
      </div>

      <div class="actions-bar">
        <button type="button" class="pill-btn primary" @click="copyAll">{{ t('copyAll') }}</button>
        <button type="button" class="pill-btn tonal" @click="copyFiltered">{{ t('copyFiltered') }}</button>
        <button type="button" class="pill-btn tonal" @click="copyBase64">{{ t('copyBase64') }}</button>
        <button type="button" class="pill-btn outlined" @click="downloadTxt">{{ t('downloadTxt') }}</button>
      </div>

      <div class="filter-strip">
        <button
          v-for="p in protocols"
          :key="p"
          type="button"
          class="filter-chip"
          :class="{ active: protoFilter === p }"
          @click="protoFilter = p"
        >
          {{ p === 'ALL' ? t('filterAll') : p }}
        </button>
      </div>

      <div v-if="!linkNodes.length" class="empty-muted">{{ t('noResults') }}</div>
      <VirtualList
        v-else
        :items="linkNodes"
        :item-height="84"
        :height="580"
      >
        <template #default="{ item }">
          <div class="link-row">
            <div class="link-main">
              <div class="link-title-row">
                <span class="link-flag">{{ codeToFlag(item.geo?.countryCode || item.claimedCountry) }}</span>
                <span class="link-tag">{{ item.tag }}</span>
                <span class="proto-badge">{{ item.protocol.toUpperCase() }}</span>
                <span v-if="item.security === 'reality'" class="sec-badge reality">REALITY</span>
                <span v-else-if="item.security === 'tls'" class="sec-badge tls">TLS</span>
              </div>
              <div class="link-uri mono">{{ item.uri }}</div>
            </div>
            <button type="button" class="copy-fab" @click="copyText(item.uri)" :title="t('copy')">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            </button>
          </div>
        </template>
      </VirtualList>
    </section>
  </div>
</template>

<style scoped>
.sub-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.card-block {
  padding: 20px;
  border-radius: var(--md-shape-xl);
  background: var(--md-sys-color-surface-container-low);
  border: 1px solid var(--md-sys-color-outline-variant);
  box-shadow: var(--shadow-soft);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.block-head.wrap {
  flex-wrap: wrap;
}

.block-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 800;
}

.pill-count {
  padding: 4px 12px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
  font-size: 0.8rem;
  font-weight: 800;
}

.balancer-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
  gap: 10px;
}

.balancer-card {
  border-radius: var(--md-shape-lg);
  background: var(--md-sys-color-surface-container);
  border: 1.5px solid var(--md-sys-color-outline-variant);
  padding: 12px 14px;
  display: flex;
  align-items: center;
  gap: 10px;
  transition: background-color 0.22s var(--md-motion-effects), border-color 0.22s var(--md-motion-effects), transform 0.2s var(--md-motion-spring-fast);
}

.balancer-card.selected {
  background: var(--md-sys-color-primary-container);
  border-color: var(--md-sys-color-primary);
}

.bal-toggle {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  text-align: left;
  padding: 2px 0;
}

.bal-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.bal-name {
  font-size: 0.94rem;
  font-weight: 800;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bal-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.bal-chip {
  padding: 3px 9px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.72rem;
  font-weight: 700;
}

.bal-chip.source {
  background: var(--md-sys-color-tertiary-container);
  color: var(--md-sys-color-on-tertiary-container);
}

.bal-chip.count {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}

.bal-copy-btn {
  flex-shrink: 0;
}

.chev {
  font-size: 1.2rem;
  font-weight: 700;
  flex-shrink: 0;
  transition: transform 0.26s var(--md-motion-effects);
}

.chev.open {
  transform: rotate(180deg);
}

.drawer-outer {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 0.34s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease;
}

.drawer-outer.open {
  grid-template-rows: 1fr;
  opacity: 1;
}

.drawer-inner {
  overflow: hidden;
  min-height: 0;
}

.bal-drawer {
  margin-top: 4px;
  padding: 16px;
  border-radius: var(--md-shape-lg);
  background: var(--md-sys-color-surface-container-high);
  border: 1.5px solid var(--md-sys-color-primary);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.drawer-title-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.drawer-name {
  font-size: 1rem;
  font-weight: 800;
  overflow-wrap: anywhere;
}

.drawer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.close-btn {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface);
  font-size: 1.35rem;
  line-height: 1;
  display: grid;
  place-items: center;
  transition: transform 0.2s var(--md-motion-spring-fast);
}

.close-btn:active {
  transform: scale(0.9);
}

.selector-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.sel-chip {
  padding: 4px 10px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-surface-container-lowest);
  font-size: 0.74rem;
  font-weight: 600;
}

.member-row {
  height: 58px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  border-radius: var(--md-shape-md);
  background: var(--md-sys-color-surface-container-lowest);
}

.member-main {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.member-flag {
  font-size: 1.15rem;
}

.member-text {
  min-width: 0;
}

.member-tag {
  font-size: 0.85rem;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.member-sub {
  font-size: 0.72rem;
  color: var(--md-sys-color-on-surface-variant);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mini-copy {
  padding: 7px 14px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
  font-size: 0.76rem;
  font-weight: 800;
  flex-shrink: 0;
  transition: transform 0.2s var(--md-motion-spring-fast);
}

.mini-copy:active {
  transform: scale(0.93);
}

.actions-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pill-btn {
  height: 38px;
  padding: 0 14px;
  border-radius: var(--md-shape-full);
  font-size: 0.82rem;
  font-weight: 700;
  white-space: nowrap;
  transition: transform 0.2s var(--md-motion-spring-fast);
}

.pill-btn:active {
  transform: scale(0.95);
}

.pill-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.pill-btn.primary {
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
}

.pill-btn.tonal {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}

.pill-btn.outlined {
  border: 1.5px solid var(--md-sys-color-outline);
  color: var(--md-sys-color-on-surface);
}

.search-input {
  height: 40px;
  min-width: 220px;
  flex: 1;
  max-width: 340px;
  padding: 0 16px;
  border-radius: var(--md-shape-full);
  border: 1.5px solid var(--md-sys-color-outline-variant);
  background: var(--md-sys-color-surface-container-lowest);
  font-size: 0.86rem;
  font-weight: 600;
}

.filter-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.filter-chip {
  padding: 7px 14px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.78rem;
  font-weight: 700;
  transition: all 0.2s var(--md-motion-spring-fast);
}

.filter-chip.active {
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
}

.link-row {
  height: 76px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: var(--md-shape-md);
  background: var(--md-sys-color-surface-container);
}

.link-main {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.link-title-row {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.link-flag {
  font-size: 1.05rem;
  flex-shrink: 0;
}

.link-tag {
  font-size: 0.88rem;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.proto-badge,
.sec-badge {
  padding: 2px 8px;
  border-radius: var(--md-shape-full);
  font-size: 0.68rem;
  font-weight: 800;
  flex-shrink: 0;
}

.proto-badge {
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
}

.sec-badge.reality {
  background: var(--md-sys-color-success-container);
  color: var(--md-sys-color-on-success-container);
}

.sec-badge.tls {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}

.link-uri {
  font-size: 0.72rem;
  color: var(--md-sys-color-on-surface-variant);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.copy-fab {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: var(--md-shape-md);
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
  transition: transform 0.2s var(--md-motion-spring-fast), background-color 0.2s;
}

.copy-fab:active {
  transform: scale(0.9);
}

.mono {
  font-family: var(--font-mono);
}

.empty-muted {
  padding: 18px;
  text-align: center;
  color: var(--md-sys-color-on-surface-variant);
  font-weight: 600;
}

@media (max-width: 640px) {
  .card-block {
    padding: 14px 12px;
    border-radius: var(--md-shape-lg);
  }
  .search-input {
    max-width: none;
    width: 100%;
    min-width: 0;
  }
  .balancer-grid {
    grid-template-columns: 1fr;
  }
  .balancer-card {
    flex-direction: column;
    align-items: stretch;
  }
  .bal-copy-btn {
    width: 100%;
  }
  .bal-drawer {
    padding: 12px;
  }
  .actions-bar .pill-btn {
    flex: 1 1 calc(50% - 4px);
    padding: 0 8px;
    font-size: 0.78rem;
  }
  .link-row {
    padding: 8px 10px;
    gap: 8px;
  }
  .link-title-row {
    gap: 5px;
    overflow: hidden;
  }
  .sec-badge {
    display: none;
  }
}
</style>
