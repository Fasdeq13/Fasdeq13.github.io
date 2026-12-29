<script setup lang="ts">
import { computed, ref } from 'vue'
import type { AnalysisReport, ServerNode } from '../types'
import { codeToFlag, getCountryName, isEuMember } from '../data/countries'
import { useI18n } from '../i18n'
import VirtualList from './VirtualList.vue'

const props = defineProps<{ report: AnalysisReport }>()
const emit = defineEmits<{ (e: 'toast', msg: string): void }>()
const { t, locale, ratingLabel } = useI18n()

const searchQuery = ref('')
const filterMode = ref<'all' | 'match' | 'mismatch' | 'duplicate' | 'insecure' | 'redirect' | 'error'>('all')
const openSection = ref<Record<string, boolean>>({
  meta: true,
  wg: true,
  dns: true,
  routing: true,
  balancers: true,
  security: true,
  inbounds: false
})

function toggleSection(key: string) {
  openSection.value[key] = !openSection.value[key]
}

const scorePercent = computed(() => Math.max(4, Math.min(100, props.report.score * 10)))
const ringCircumference = 2 * Math.PI * 52
const ringOffset = computed(() => ringCircumference * (1 - scorePercent.value / 100))

const tierClass = computed(() => `tier-${props.report.tier}`)

const formatLabel = computed(() => {
  switch (props.report.format) {
    case 'mihomo': return t('formatMihomo')
    case 'xray': return t('formatXray')
    case 'wireguard': return t('formatWg')
    case 'amneziawg': return t('formatAwg')
    case 'uri-list': return t('formatUri')
    default: return t('formatMixed')
  }
})

const hasWgParams = computed(() => Object.keys(props.report.anatomy.wgParams || {}).length > 0)

const mismatchedServers = computed(() =>
  props.report.servers.filter((s) => s.matchStatus === 'mismatch' || s.suspiciousRedirect)
)

const filteredServers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return props.report.servers.filter((s) => {
    if (filterMode.value === 'match' && s.matchStatus !== 'match') return false
    if (filterMode.value === 'mismatch' && s.matchStatus !== 'mismatch') return false
    if (filterMode.value === 'duplicate' && s.duplicateIpCount <= 1) return false
    if (filterMode.value === 'insecure' && !s.insecure && !s.weakCipher) return false
    if (filterMode.value === 'redirect' && !s.suspiciousRedirect) return false
    if (filterMode.value === 'error' && !s.dnsFailed && !s.geo?.isPrivate) return false
    if (!q) return true
    const realName = s.geo?.countryCode ? getCountryName(s.geo.countryCode, locale.value).toLowerCase() : ''
    const claimedName = s.claimedCountry ? getCountryName(s.claimedCountry, locale.value).toLowerCase() : ''
    return (
      s.tag.toLowerCase().includes(q) ||
      s.host.toLowerCase().includes(q) ||
      s.resolvedIp.toLowerCase().includes(q) ||
      s.protocol.toLowerCase().includes(q) ||
      realName.includes(q) ||
      claimedName.includes(q) ||
      (s.geo?.isp || '').toLowerCase().includes(q)
    )
  })
})

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let val = bytes
  let i = 0
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024
    i++
  }
  return `${val.toFixed(val >= 100 ? 0 : 1)} ${units[i]}`
}

const usedTraffic = computed(() => props.report.meta.upload + props.report.meta.download)
const trafficPercent = computed(() => {
  if (!props.report.meta.total) return 0
  return Math.min(100, Math.round((usedTraffic.value / props.report.meta.total) * 100))
})

const expiryText = computed(() => {
  const exp = props.report.meta.expire
  if (!exp) return t('unlimited')
  const ms = exp > 1e12 ? exp : exp * 1000
  try {
    return new Date(ms).toLocaleDateString(locale.value === 'zh' ? 'zh-CN' : locale.value)
  } catch {
    return '—'
  }
})

const hasMeta = computed(() => {
  const m = props.report.meta
  return Boolean(m.title || m.total || m.upload || m.download || m.expire || m.updateInterval || m.announce)
})

function countryText(code: string): string {
  if (!code) return t('unknownCountry')
  return `${codeToFlag(code)} ${getCountryName(code, locale.value)}`
}

async function copyText(val: string) {
  try {
    await navigator.clipboard.writeText(val)
    emit('toast', t('copied'))
  } catch {
    emit('toast', val)
  }
}

function statusBadgeClass(s: ServerNode): string {
  if (s.matchStatus === 'match') return 'ok'
  if (s.matchStatus === 'mismatch' || s.suspiciousRedirect) return 'bad'
  if (s.matchStatus === 'error') return 'bad'
  return 'neutral'
}
</script>

<template>
  <div class="report-wrap">
    <section class="score-hero" :class="tierClass">
      <div class="score-ring-box">
        <svg viewBox="0 0 128 128" class="score-svg">
          <circle cx="64" cy="64" r="52" class="ring-track" />
          <circle
            cx="64"
            cy="64"
            r="52"
            class="ring-value"
            :stroke-dasharray="ringCircumference"
            :stroke-dashoffset="ringOffset"
          />
        </svg>
        <div class="score-center">
          <span class="score-num">{{ report.score.toFixed(report.score % 1 === 0 ? 0 : 1) }}</span>
          <span class="score-max">/10</span>
        </div>
      </div>

      <div class="score-meta">
        <div class="score-tier-row">
          <span class="tier-pill">{{ ratingLabel(report.tier) }}</span>
          <span class="format-pill">{{ formatLabel }}</span>
          <span v-if="report.meta.title" class="title-pill">{{ report.meta.title }}</span>
        </div>

        <div class="hero-mini-grid">
          <div class="mini-stat">
            <span class="mini-val">{{ report.totalServers }}</span>
            <span class="mini-lbl">{{ t('statServers') }}</span>
          </div>
          <div class="mini-stat">
            <span class="mini-val">{{ report.claimedCountries.length }} / {{ report.realCountries.length }}</span>
            <span class="mini-lbl">{{ t('claimedVsReal') }}</span>
          </div>
          <div class="mini-stat">
            <span class="mini-val">{{ report.uniqueIpCount }}</span>
            <span class="mini-lbl">{{ t('statUniqueIps') }}</span>
          </div>
        </div>
      </div>
    </section>

    <section class="kpi-grid">
      <article class="kpi-card primary">
        <span class="kpi-num">{{ report.totalServers }}</span>
        <span class="kpi-label">{{ t('statServers') }}</span>
      </article>
      <article class="kpi-card secondary">
        <span class="kpi-num">{{ report.realCountries.length }}</span>
        <span class="kpi-label">{{ t('statRealCountries') }}</span>
      </article>
      <article class="kpi-card good">
        <span class="kpi-num">{{ report.matchedCount }}</span>
        <span class="kpi-label">{{ t('statMatched') }}</span>
      </article>
      <article class="kpi-card bad">
        <span class="kpi-num">{{ report.mismatchCount }}</span>
        <span class="kpi-label">{{ t('statMismatch') }}</span>
      </article>
      <article class="kpi-card warn">
        <span class="kpi-num">{{ report.duplicateClusters.length }}</span>
        <span class="kpi-label">{{ t('statDuplicates') }}</span>
      </article>
      <article class="kpi-card neutral">
        <span class="kpi-num">{{ report.redirectCount }}</span>
        <span class="kpi-label">{{ t('statRedirects') }}</span>
      </article>
    </section>

    <section v-if="report.issues.length" class="card-block">
      <h3 class="block-title">{{ t('alertsTitle') }}</h3>
      <div class="issues-grid">
        <div
          v-for="issue in report.issues"
          :key="issue.id"
          class="issue-chip"
          :class="issue.severity"
        >
          <span class="issue-dot"></span>
          <span>{{ t(issue.code as any, issue.params) }}</span>
        </div>
      </div>
    </section>

    <section class="card-block">
      <div class="block-head">
        <h3 class="block-title">{{ t('mismatchesTitle') }}</h3>
        <span class="count-pill" :class="mismatchedServers.length ? 'bad' : 'good'">
          {{ mismatchedServers.length }}
        </span>
      </div>

      <div v-if="!mismatchedServers.length" class="empty-good">
        <span>✓ {{ t('noMismatches') }}</span>
      </div>

      <VirtualList
        v-else
        :items="mismatchedServers"
        :item-height="94"
        :height="Math.min(480, mismatchedServers.length * 94 + 6)"
      >
        <template #default="{ item }">
          <div class="mismatch-row">
            <div class="mm-main">
              <div class="mm-tag">{{ item.tag }}</div>
              <div class="mm-sub">
                <span class="mono-sm" @click="copyText(item.resolvedIp || item.host)">
                  {{ item.resolvedIp || item.host }}
                </span>
                <span v-if="item.geo?.city">· {{ item.geo.city }}</span>
                <span v-if="item.geo?.isp">· {{ item.geo.isp }}</span>
                <span v-if="item.geo?.source">· {{ item.geo.source }}</span>
              </div>
            </div>
            <div class="mm-compare">
              <span class="flag-tag claimed">{{ countryText(item.claimedCountry) }}</span>
              <span class="arrow">→</span>
              <span class="flag-tag actual">
                {{ item.geo?.isPrivate ? 'LAN' : countryText(item.geo?.countryCode || '') }}
              </span>
              <span v-if="item.duplicateIpCount > 1" class="mini-badge warn">{{ t('duplicateBadge') }} ×{{ item.duplicateIpCount }}</span>
              <span v-if="item.suspiciousRedirect" class="mini-badge bad">{{ t('redirectBadge') }}</span>
              <span v-if="item.geo?.anycast" class="mini-badge info">{{ t('geoAnycast') }}</span>
              <span v-if="item.geo?.conflictCode" class="mini-badge warn">{{ t('geoConflict') }}: {{ item.geo.conflictCode }}</span>
            </div>
          </div>
        </template>
      </VirtualList>
    </section>

    <section class="charts-grid">
      <article class="card-block">
        <h3 class="block-title">{{ t('countriesChartTitle') }}</h3>
        <div v-if="!report.realCountries.length" class="empty-muted">{{ t('noResults') }}</div>
        <div v-else class="bar-list">
          <div v-for="c in report.realCountries.slice(0, 12)" :key="c.code" class="bar-row">
            <span class="bar-name">{{ countryText(c.code) }}</span>
            <div class="bar-track">
              <div class="bar-fill tertiary" :style="{ width: `${Math.max(4, c.percent)}%` }"></div>
            </div>
            <span class="bar-val">{{ c.count }}</span>
          </div>
        </div>
      </article>

      <article class="card-block">
        <h3 class="block-title">{{ t('protocolsTitle') }}</h3>
        <div class="bar-list">
          <div v-for="p in report.protocols" :key="p.name" class="bar-row">
            <span class="bar-name mono">{{ p.name }}</span>
            <div class="bar-track">
              <div class="bar-fill primary" :style="{ width: `${Math.max(4, p.percent)}%` }"></div>
            </div>
            <span class="bar-val">{{ p.count }}</span>
          </div>
        </div>
        <div class="chip-strip">
          <span v-for="tr in report.transports" :key="tr.name" class="tonal-chip">
            {{ tr.name }} · {{ tr.count }}
          </span>
        </div>
      </article>
    </section>

    <section v-if="report.duplicateClusters.length" class="card-block">
      <div class="block-head">
        <h3 class="block-title">{{ t('duplicatesTitle') }}</h3>
        <span class="count-pill warn">{{ report.duplicateClusters.length }}</span>
      </div>
      <div class="dup-grid">
        <div
          v-for="cl in report.duplicateClusters.slice(0, 24)"
          :key="cl.ip"
          class="dup-card"
          :class="{ conflict: cl.hasMultiCountryConflict }"
        >
          <div class="dup-head">
            <button type="button" class="mono-btn" @click="copyText(cl.ip)">
              {{ codeToFlag(cl.countryCode) }} {{ cl.ip }}
            </button>
            <span class="mini-badge" :class="cl.hasMultiCountryConflict ? 'bad' : 'warn'">×{{ cl.count }}</span>
          </div>
          <div v-if="cl.claimedCountries.length" class="dup-countries">
            <span class="dup-claimed">{{ cl.claimedCountries.map((c) => countryText(c)).join(', ') }}</span>
            <span v-if="cl.countryCode && cl.hasMismatchWithReal" class="dup-real"> → {{ countryText(cl.countryCode) }}</span>
          </div>
          <span v-if="cl.hasMultiCountryConflict" class="mini-badge bad dup-flag">{{ t('dupMultiBadge') }}</span>
          <div class="dup-tags">{{ cl.tags.slice(0, 5).join(' · ') }}<span v-if="cl.tags.length > 5"> +{{ cl.tags.length - 5 }}</span></div>
        </div>
      </div>
    </section>

    <section class="card-block">
      <h3 class="block-title">{{ t('anatomyTitle') }}</h3>
      <div class="anatomy-list">
        <div v-if="hasMeta" class="anatomy-item">
          <button type="button" class="anatomy-head" @click="toggleSection('meta')">
            <span>{{ t('secSubMeta') }}</span>
            <span class="chev" :class="{ open: openSection.meta }">⌄</span>
          </button>
          <div v-show="openSection.meta" class="anatomy-body">
            <div class="kv-grid">
              <div v-if="report.meta.total" class="kv">
                <span class="k">{{ t('trafficUsed') }}</span>
                <span class="v">{{ formatBytes(usedTraffic) }} / {{ formatBytes(report.meta.total) }}</span>
              </div>
              <div class="kv">
                <span class="k">{{ t('expires') }}</span>
                <span class="v">{{ expiryText }}</span>
              </div>
              <div v-if="report.meta.updateInterval" class="kv">
                <span class="k">{{ t('interval') }}</span>
                <span class="v">{{ report.meta.updateInterval }}h</span>
              </div>
              <div class="kv">
                <span class="k">{{ t('formatLabel') }}</span>
                <span class="v">{{ formatLabel }}</span>
              </div>
            </div>
            <div v-if="report.meta.total" class="traffic-bar">
              <div class="traffic-fill" :style="{ width: `${trafficPercent}%` }"></div>
            </div>
          </div>
        </div>

        <div v-if="hasWgParams" class="anatomy-item">
          <button type="button" class="anatomy-head" @click="toggleSection('wg')">
            <span>{{ t('secWgParams') }}</span>
            <span class="chev" :class="{ open: openSection.wg }">⌄</span>
          </button>
          <div v-show="openSection.wg" class="anatomy-body">
            <div class="kv-grid">
              <div v-for="(val, key) in report.anatomy.wgParams" :key="key" class="kv">
                <span class="k">{{ key }}</span>
                <span class="v mono-sm">{{ val }}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="anatomy-item">
          <button type="button" class="anatomy-head" @click="toggleSection('security')">
            <span>{{ t('secSecurity') }}</span>
            <span class="chev" :class="{ open: openSection.security }">⌄</span>
          </button>
          <div v-show="openSection.security" class="anatomy-body">
            <div class="kv-grid">
              <div class="kv"><span class="k">{{ t('realityCount') }}</span><span class="v good-txt">{{ report.anatomy.realityCount }}</span></div>
              <div class="kv"><span class="k">{{ t('tlsCount') }}</span><span class="v">{{ report.anatomy.tlsCount }}</span></div>
              <div class="kv"><span class="k">{{ t('noneSecCount') }}</span><span class="v">{{ report.anatomy.noneSecurityCount }}</span></div>
              <div class="kv"><span class="k">{{ t('insecureCount') }}</span><span class="v" :class="report.anatomy.insecureCount ? 'bad-txt' : ''">{{ report.anatomy.insecureCount }}</span></div>
              <div class="kv"><span class="k">{{ t('weakCipherCount') }}</span><span class="v" :class="report.anatomy.weakCipherCount ? 'warn-txt' : ''">{{ report.anatomy.weakCipherCount }}</span></div>
            </div>
          </div>
        </div>

        <div class="anatomy-item">
          <button type="button" class="anatomy-head" @click="toggleSection('dns')">
            <span>{{ t('secDns') }}</span>
            <span class="chev" :class="{ open: openSection.dns }">⌄</span>
          </button>
          <div v-show="openSection.dns" class="anatomy-body">
            <div class="kv-grid">
              <div class="kv"><span class="k">{{ t('dnsCount') }}</span><span class="v">{{ report.anatomy.dnsServers.length }}</span></div>
              <div class="kv"><span class="k">{{ t('fakeDns') }}</span><span class="v">{{ report.anatomy.hasFakeDns ? t('yes') : t('no') }}</span></div>
              <div class="kv"><span class="k">{{ t('observatory') }}</span><span class="v">{{ report.anatomy.hasObservatory ? t('yes') : t('no') }}</span></div>
            </div>
            <div v-if="report.anatomy.dnsServers.length" class="chip-strip">
              <span v-for="d in report.anatomy.dnsServers.slice(0, 12)" :key="d" class="tonal-chip mono">{{ d }}</span>
            </div>
          </div>
        </div>

        <div class="anatomy-item">
          <button type="button" class="anatomy-head" @click="toggleSection('routing')">
            <span>{{ t('secRouting') }}</span>
            <span class="chev" :class="{ open: openSection.routing }">⌄</span>
          </button>
          <div v-show="openSection.routing" class="anatomy-body">
            <div class="kv-grid">
              <div class="kv"><span class="k">{{ t('rulesTotal') }}</span><span class="v">{{ report.anatomy.routingRuleCount }}</span></div>
              <div class="kv"><span class="k">{{ t('rulesDirect') }}</span><span class="v">{{ report.anatomy.directRuleCount }}</span></div>
              <div class="kv"><span class="k">{{ t('rulesBlock') }}</span><span class="v">{{ report.anatomy.blockRuleCount }}</span></div>
              <div class="kv"><span class="k">{{ t('rulesProxy') }}</span><span class="v">{{ report.anatomy.proxyRuleCount }}</span></div>
              <div class="kv"><span class="k">{{ t('geoRules') }}</span><span class="v">{{ report.anatomy.hasGeoRules ? t('yes') : t('no') }}</span></div>
              <div class="kv"><span class="k">{{ t('privateBypass') }}</span><span class="v">{{ report.anatomy.hasPrivateBypass ? t('yes') : t('no') }}</span></div>
            </div>
            <div v-if="report.anatomy.sampleRules.length" class="rule-list">
              <div v-for="(r, i) in report.anatomy.sampleRules.slice(0, 10)" :key="i" class="rule-line mono">{{ r }}</div>
            </div>
          </div>
        </div>

        <div class="anatomy-item">
          <button type="button" class="anatomy-head" @click="toggleSection('inbounds')">
            <span>{{ t('secInbounds') }}</span>
            <span class="chev" :class="{ open: openSection.inbounds }">⌄</span>
          </button>
          <div v-show="openSection.inbounds" class="anatomy-body">
            <div class="kv-grid">
              <div class="kv"><span class="k">{{ t('tun') }}</span><span class="v">{{ report.anatomy.hasTun ? t('yes') : t('no') }}</span></div>
              <div class="kv"><span class="k">{{ t('sniffer') }}</span><span class="v">{{ report.anatomy.hasSniffer ? t('yes') : t('no') }}</span></div>
              <div class="kv"><span class="k">{{ t('ruleProviders') }}</span><span class="v">{{ report.anatomy.ruleProviders.length }}</span></div>
              <div class="kv"><span class="k">{{ t('proxyProviders') }}</span><span class="v">{{ report.anatomy.proxyProviders.length }}</span></div>
            </div>
            <div v-if="report.anatomy.inbounds.length" class="chip-strip">
              <span v-for="inb in report.anatomy.inbounds" :key="inb" class="tonal-chip mono">{{ inb }}</span>
            </div>
            <div v-if="report.anatomy.outboundsIgnored.length" class="chip-strip">
              <span v-for="ig in report.anatomy.outboundsIgnored.slice(0, 8)" :key="ig" class="tonal-chip">{{ ig }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="card-block">
      <div class="block-head wrap">
        <h3 class="block-title">{{ t('allServersTitle') }} ({{ filteredServers.length }})</h3>
        <input
          v-model="searchQuery"
          type="search"
          class="search-input"
          :placeholder="t('searchPlaceholder')"
        />
      </div>

      <div class="filter-strip">
        <button
          v-for="mode in (['all', 'match', 'mismatch', 'duplicate', 'redirect', 'insecure', 'error'] as const)"
          :key="mode"
          type="button"
          class="filter-chip"
          :class="{ active: filterMode === mode }"
          @click="filterMode = mode"
        >
          {{
            mode === 'all' ? t('filterAll')
              : mode === 'match' ? t('filterMatch')
                : mode === 'mismatch' ? t('filterMismatch')
                  : mode === 'duplicate' ? t('filterDuplicate')
                    : mode === 'redirect' ? t('filterRedirect')
                      : mode === 'insecure' ? t('filterInsecure')
                        : t('filterError')
          }}
        </button>
      </div>

      <div v-if="!filteredServers.length" class="empty-muted">{{ t('noResults') }}</div>
      <VirtualList
        v-else
        :items="filteredServers"
        :item-height="80"
        :height="540"
      >
        <template #default="{ item }">
          <div class="srv-row">
            <div class="srv-left">
              <span class="status-dot" :class="statusBadgeClass(item)"></span>
              <div class="srv-text">
                <div class="srv-tag">{{ item.tag }}</div>
                <div class="srv-sub">
                  <span class="mono-sm">{{ item.resolvedIp || item.host }}:{{ item.port }}</span>
                  <span>· {{ item.protocol.toUpperCase() }}</span>
                  <span>· {{ item.transport.toUpperCase() }}</span>
                  <span v-if="item.security !== 'none'">· {{ item.security.toUpperCase() }}</span>
                </div>
              </div>
            </div>
            <div class="srv-right">
              <span class="geo-pill" :class="statusBadgeClass(item)">
                <template v-if="item.geo?.isPrivate">LAN</template>
                <template v-else-if="item.geo?.countryCode">
                  {{ codeToFlag(item.geo.countryCode) }} {{ item.geo.countryCode }}<template v-if="item.claimedCountry === 'EU' && isEuMember(item.geo.countryCode)"> · {{ t('euBadge') }}</template>
                </template>
                <template v-else>{{ item.dnsFailed ? 'ERR' : '—' }}</template>
              </span>
              <span v-if="item.duplicateIpCount > 1" class="mini-badge warn">×{{ item.duplicateIpCount }}</span>
              <span v-if="item.geo?.anycast" class="mini-badge info">CDN</span>
              <span v-if="item.geo?.conflictCode" class="mini-badge warn">!{{ item.geo.conflictCode }}</span>
              <span v-if="item.insecure" class="mini-badge bad">!TLS</span>
              <span v-else-if="item.geo?.hosting" class="mini-badge info">{{ t('hostingTag') }}</span>
            </div>
          </div>
        </template>
      </VirtualList>
    </section>
  </div>
</template>

<style scoped>
.report-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.score-hero {
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 24px;
  border-radius: var(--md-shape-xl);
  background: var(--md-sys-color-surface-container-low);
  border: 1px solid var(--md-sys-color-outline-variant);
  box-shadow: var(--shadow-soft);
}

.score-ring-box {
  position: relative;
  width: 128px;
  height: 128px;
  flex-shrink: 0;
}

.score-svg {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.ring-track {
  fill: none;
  stroke: var(--md-sys-color-surface-container-highest);
  stroke-width: 12;
}

.ring-value {
  fill: none;
  stroke-width: 12;
  stroke-linecap: round;
  transition: stroke-dashoffset 0.7s var(--md-motion-spring-default);
}

.tier-excellent .ring-value { stroke: var(--md-sys-color-success); }
.tier-good .ring-value { stroke: var(--md-sys-color-primary); }
.tier-unsatisfactory .ring-value { stroke: var(--md-sys-color-warning); }
.tier-notRecommended .ring-value { stroke: var(--md-sys-color-error); }

.score-center {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: baseline;
  justify-content: center;
  padding-top: 42px;
  gap: 2px;
}

.score-num {
  font-size: 2.3rem;
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.score-max {
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--md-sys-color-on-surface-variant);
}

.score-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.score-tier-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.tier-pill {
  padding: 8px 18px;
  border-radius: var(--md-shape-full);
  font-size: 0.96rem;
  font-weight: 800;
}

.tier-excellent .tier-pill { background: var(--md-sys-color-success-container); color: var(--md-sys-color-on-success-container); }
.tier-good .tier-pill { background: var(--md-sys-color-primary-container); color: var(--md-sys-color-on-primary-container); }
.tier-unsatisfactory .tier-pill { background: var(--md-sys-color-warning-container); color: var(--md-sys-color-on-warning-container); }
.tier-notRecommended .tier-pill { background: var(--md-sys-color-error-container); color: var(--md-sys-color-on-error-container); }

.format-pill,
.title-pill {
  padding: 6px 13px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.8rem;
  font-weight: 700;
}

.hero-mini-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.mini-stat {
  padding: 12px 14px;
  border-radius: var(--md-shape-md);
  background: var(--md-sys-color-surface-container);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mini-val {
  font-size: 1.25rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.mini-lbl {
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--md-sys-color-on-surface-variant);
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 10px;
}

.kpi-card {
  padding: 16px 14px;
  border-radius: var(--md-shape-lg);
  display: flex;
  flex-direction: column;
  gap: 4px;
  border: 1px solid transparent;
}

.kpi-card.primary { background: var(--md-sys-color-primary-container); color: var(--md-sys-color-on-primary-container); }
.kpi-card.secondary { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.kpi-card.good { background: var(--md-sys-color-success-container); color: var(--md-sys-color-on-success-container); }
.kpi-card.bad { background: var(--md-sys-color-error-container); color: var(--md-sys-color-on-error-container); }
.kpi-card.warn { background: var(--md-sys-color-warning-container); color: var(--md-sys-color-on-warning-container); }
.kpi-card.neutral { background: var(--md-sys-color-surface-container-high); color: var(--md-sys-color-on-surface); }

.kpi-num {
  font-size: 1.65rem;
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.kpi-label {
  font-size: 0.75rem;
  font-weight: 700;
  opacity: 0.88;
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
  letter-spacing: -0.01em;
}

.count-pill {
  padding: 4px 12px;
  border-radius: var(--md-shape-full);
  font-size: 0.8rem;
  font-weight: 800;
}

.count-pill.bad { background: var(--md-sys-color-error-container); color: var(--md-sys-color-on-error-container); }
.count-pill.good { background: var(--md-sys-color-success-container); color: var(--md-sys-color-on-success-container); }
.count-pill.warn { background: var(--md-sys-color-warning-container); color: var(--md-sys-color-on-warning-container); }

.issues-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.issue-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: var(--md-shape-full);
  font-size: 0.83rem;
  font-weight: 700;
}

.issue-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
}

.issue-chip.critical { background: var(--md-sys-color-error-container); color: var(--md-sys-color-on-error-container); }
.issue-chip.warning { background: var(--md-sys-color-warning-container); color: var(--md-sys-color-on-warning-container); }
.issue-chip.info { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.issue-chip.good { background: var(--md-sys-color-success-container); color: var(--md-sys-color-on-success-container); }

.empty-good {
  padding: 16px;
  border-radius: var(--md-shape-md);
  background: var(--md-sys-color-success-container);
  color: var(--md-sys-color-on-success-container);
  font-weight: 700;
  font-size: 0.9rem;
}

.empty-muted {
  padding: 18px;
  text-align: center;
  color: var(--md-sys-color-on-surface-variant);
  font-weight: 600;
}

.mismatch-row {
  height: 78px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--md-shape-md);
  background: var(--md-sys-color-surface-container);
  border: 1px solid var(--md-sys-color-outline-variant);
}

.mm-main {
  min-width: 0;
  flex: 1;
}

.mm-tag {
  font-weight: 700;
  font-size: 0.9rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mm-sub {
  font-size: 0.78rem;
  color: var(--md-sys-color-on-surface-variant);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: flex;
  gap: 6px;
}

.mono-sm {
  font-family: var(--font-mono);
  cursor: pointer;
}

.mm-compare {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.flag-tag {
  padding: 4px 10px;
  border-radius: var(--md-shape-full);
  font-size: 0.78rem;
  font-weight: 700;
  white-space: nowrap;
}

.flag-tag.claimed {
  background: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface);
}

.flag-tag.actual {
  background: var(--md-sys-color-error-container);
  color: var(--md-sys-color-on-error-container);
}

.arrow {
  font-weight: 800;
  color: var(--md-sys-color-error);
}

.charts-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.bar-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.bar-row {
  display: grid;
  grid-template-columns: minmax(90px, 140px) 1fr 40px;
  align-items: center;
  gap: 10px;
}

.bar-name {
  font-size: 0.82rem;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bar-name.mono {
  font-family: var(--font-mono);
}

.bar-track {
  height: 12px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-surface-container-highest);
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  border-radius: var(--md-shape-full);
  transition: width 0.5s var(--md-motion-spring-default);
}

.bar-fill.primary { background: var(--md-sys-color-primary); }
.bar-fill.tertiary { background: var(--md-sys-color-tertiary); }

.bar-val {
  text-align: right;
  font-size: 0.8rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.chip-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.tonal-chip {
  padding: 5px 11px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.76rem;
  font-weight: 700;
}

.tonal-chip.mono {
  font-family: var(--font-mono);
}

.dup-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 10px;
}

.dup-card {
  padding: 12px 14px;
  border-radius: var(--md-shape-md);
  background: var(--md-sys-color-surface-container);
  border: 1px solid var(--md-sys-color-outline-variant);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dup-card.conflict {
  background: var(--md-sys-color-error-container);
  color: var(--md-sys-color-on-error-container);
  border-color: var(--md-sys-color-error);
}

.dup-card.conflict .mono-btn,
.dup-card.conflict .dup-real {
  color: var(--md-sys-color-on-error-container);
}

.dup-card.conflict .dup-tags {
  color: var(--md-sys-color-on-error-container);
  opacity: 0.86;
}

.dup-countries {
  font-size: 0.78rem;
  font-weight: 700;
  line-height: 1.3;
}

.dup-real {
  color: var(--md-sys-color-error);
  font-weight: 800;
}

.dup-flag {
  align-self: flex-start;
}

.dup-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.mono-btn {
  font-family: var(--font-mono);
  font-size: 0.82rem;
  font-weight: 700;
  padding: 0;
  color: var(--md-sys-color-primary);
}

.dup-tags {
  font-size: 0.76rem;
  color: var(--md-sys-color-on-surface-variant);
  line-height: 1.35;
}

.anatomy-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.anatomy-item {
  border-radius: var(--md-shape-lg);
  background: var(--md-sys-color-surface-container);
  overflow: hidden;
  border: 1px solid var(--md-sys-color-outline-variant);
}

.anatomy-head {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  font-size: 0.92rem;
  font-weight: 700;
  text-align: left;
}

.chev {
  font-size: 1.15rem;
  transition: transform 0.25s var(--md-motion-spring-fast);
}

.chev.open {
  transform: rotate(180deg);
}

.anatomy-body {
  padding: 0 18px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.kv-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
  gap: 8px;
}

.kv {
  padding: 10px 12px;
  border-radius: var(--md-shape-sm);
  background: var(--md-sys-color-surface-container-low);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.kv .k {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--md-sys-color-on-surface-variant);
  text-transform: uppercase;
}

.kv .v {
  font-size: 0.94rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.good-txt { color: var(--md-sys-color-success); }
.bad-txt { color: var(--md-sys-color-error); }
.warn-txt { color: var(--md-sys-color-warning); }

.traffic-bar {
  height: 10px;
  border-radius: var(--md-shape-full);
  background: var(--md-sys-color-surface-container-highest);
  overflow: hidden;
}

.traffic-fill {
  height: 100%;
  border-radius: var(--md-shape-full);
  background: linear-gradient(90deg, var(--md-sys-color-primary), var(--md-sys-color-tertiary));
}

.rule-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.rule-line {
  padding: 6px 10px;
  border-radius: 10px;
  background: var(--md-sys-color-surface-container-low);
  font-family: var(--font-mono);
  font-size: 0.75rem;
  color: var(--md-sys-color-on-surface-variant);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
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
  font-size: 0.8rem;
  font-weight: 700;
  transition: all 0.2s var(--md-motion-spring-fast);
}

.filter-chip.active {
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
}

.srv-row {
  height: 72px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: var(--md-shape-md);
  background: var(--md-sys-color-surface-container);
}

.srv-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.status-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

.status-dot.ok { background: var(--md-sys-color-success); }
.status-dot.bad { background: var(--md-sys-color-error); }
.status-dot.neutral { background: var(--md-sys-color-outline); }

.srv-text {
  min-width: 0;
}

.srv-tag {
  font-size: 0.88rem;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.srv-sub {
  font-size: 0.74rem;
  color: var(--md-sys-color-on-surface-variant);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: flex;
  gap: 5px;
}

.srv-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.geo-pill {
  padding: 4px 10px;
  border-radius: var(--md-shape-full);
  font-size: 0.76rem;
  font-weight: 800;
}

.geo-pill.ok { background: var(--md-sys-color-success-container); color: var(--md-sys-color-on-success-container); }
.geo-pill.bad { background: var(--md-sys-color-error-container); color: var(--md-sys-color-on-error-container); }
.geo-pill.neutral { background: var(--md-sys-color-surface-container-highest); color: var(--md-sys-color-on-surface-variant); }

.mini-badge {
  padding: 3px 8px;
  border-radius: var(--md-shape-full);
  font-size: 0.7rem;
  font-weight: 800;
}

.mini-badge.bad { background: var(--md-sys-color-error-container); color: var(--md-sys-color-on-error-container); }
.mini-badge.warn { background: var(--md-sys-color-warning-container); color: var(--md-sys-color-on-warning-container); }
.mini-badge.info { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }

@media (max-width: 900px) {
  .kpi-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .charts-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .score-hero {
    flex-direction: column;
    text-align: center;
    padding: 18px 14px;
    gap: 16px;
  }
  .score-tier-row {
    justify-content: center;
  }
  .hero-mini-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
  }
  .mini-stat {
    padding: 10px 6px;
    min-width: 0;
  }
  .mini-val {
    font-size: 0.98rem;
  }
  .mini-lbl {
    font-size: 0.68rem;
    line-height: 1.2;
    overflow-wrap: break-word;
  }
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .kpi-card {
    padding: 14px 12px;
  }
  .kpi-num {
    font-size: 1.45rem;
  }
  .mismatch-row {
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    height: 86px;
    padding: 9px 12px;
    gap: 5px;
  }
  .mm-main {
    width: 100%;
  }
  .mm-compare {
    justify-content: flex-start;
    width: 100%;
    overflow: hidden;
    flex-wrap: nowrap;
  }
  .flag-tag {
    font-size: 0.72rem;
    padding: 3px 8px;
  }
  .srv-row {
    padding: 8px 10px;
    gap: 8px;
  }
  .srv-right {
    flex-direction: column;
    align-items: flex-end;
    gap: 3px;
  }
  .bar-row {
    grid-template-columns: minmax(84px, 118px) 1fr 34px;
    gap: 8px;
  }
  .card-block {
    padding: 14px 12px;
    border-radius: var(--md-shape-lg);
  }
  .block-title {
    font-size: 0.96rem;
  }
  .search-input {
    max-width: none;
    width: 100%;
    min-width: 0;
  }
}
</style>
