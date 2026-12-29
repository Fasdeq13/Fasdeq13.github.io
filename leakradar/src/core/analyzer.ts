import type {
  AnalysisIssue,
  AnalysisReport,
  CountryStat,
  DuplicateCluster,
  HwidConfig,
  OptionsConfig,
  ProgressState,
  ProtocolStat,
  RatingTier,
  ServerNode
} from '../types'
import { AppError, decodeUserInput } from './linkDecoder'
import { createEmptyMeta, fetchSubscription } from './fetcher'
import { parseSubscriptionPayload } from './parsers'
import { checkServersGeo } from './geoChecker'
import { doesCountryMatchClaim } from '../data/countries'

const STUB_HOST_RX = /^(0\.0\.0\.0|127\.0\.0\.1|localhost|::1|none|null|error|expired|invalid|blocked|limit|dummy|placeholder|example\.(com|org|net)|.*\.invalid|.*\.localhost)$/i
const STUB_UUID_RX = /^0+(-0+)*$/

function isStubServer(s: ServerNode): boolean {
  const host = s.host.trim().toLowerCase()
  if (STUB_HOST_RX.test(host) || s.port === 0 || s.port === 1) return true
  if (s.uri) {
    const m = s.uri.match(/^[a-z0-9+.-]+:\/\/([^@/?#]+)@/i)
    if (m && m[1]) {
      const user = decodeURIComponent(m[1]).trim()
      if (STUB_UUID_RX.test(user) || user === '000' || user === 'none' || user === 'error') {
        return true
      }
    }
  }
  return false
}

export function detectSubscriptionErrorReason(text: string): { key: string; detail: string } | null {
  const sample = text.trim()
  if (!sample) return null
  const lower = sample.toLowerCase()
  if (/лимит\s*устройств|превышен\s*лимит|максимум\s*устройств|нет\s*свободн\w*\s*слот|слот\w*\s*занят|device\s*limit|max(imum)?\s*devices|too\s*many\s*devices|hwid\s*limit|no\s*free\s*slots?|设备.*上限|设备数|l[ií]mite\s*de\s*dispositivos/i.test(lower)) {
    return { key: 'errorSubDeviceLimit', detail: cleanReasonText(sample) }
  }
  if (/подписка\s*истек|истекла\s*подписк|срок\s*действ\w*\s*истек|подписка\s*закончил|просроч|expired|has\s*expired|subscription\s*ended|已过期|已到期|expirad|caducad/i.test(lower)) {
    return { key: 'errorSubExpired', detail: cleanReasonText(sample) }
  }
  if (/лимит\s*трафик|трафик\s*закончил|закончился\s*трафик|исчерпан\s*трафик|превышен\s*трафик|traffic\s*limit|quota\s*exceeded|data\s*limit|bandwidth\s*limit|out\s*of\s*traffic|流量.*完|流量.*超|l[ií]mite\s*de\s*tr[aá]fico/i.test(lower)) {
    return { key: 'errorSubTrafficLimit', detail: cleanReasonText(sample) }
  }
  if (/заблокирован|отключен|неактивн|аккаунт\s*забан|suspended|disabled|banned|blocked|account\s*inactive|禁用|封禁|bloquead|suspendid/i.test(lower)) {
    return { key: 'errorSubBlocked', detail: cleanReasonText(sample) }
  }
  if (/неверн\w*\s*hwid|требуется\s*hwid|hwid\s*required|invalid\s*hwid|bad\s*hwid|hwid\s*error/i.test(lower)) {
    return { key: 'errorSubHwid', detail: cleanReasonText(sample) }
  }
  return null
}

function cleanReasonText(raw: string): string {
  const firstLine = raw.split(/\r?\n/)[0] || ''
  return firstLine
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F1E6}-\u{1F1FF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
}

function isGenericStubTag(tag: string): boolean {
  const t = tag.trim()
  if (!t || t.length < 3) return true
  return /^(vless|vmess|trojan|ss|hysteria2?|tuic|wireguard|amneziawg)\s+(0\.0\.0\.0|127\.0\.0\.1|localhost)/i.test(t)
}

function countStats(values: string[]): CountryStat[] {
  const map = new Map<string, number>()
  let total = 0
  for (const v of values) {
    if (!v) continue
    map.set(v, (map.get(v) || 0) + 1)
    total++
  }
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([code, count]) => ({
      code,
      count,
      percent: total ? Math.round((count / total) * 1000) / 10 : 0
    }))
}

function countNamed(values: string[]): ProtocolStat[] {
  return countStats(values).map((x) => ({
    name: x.code,
    count: x.count,
    percent: x.percent
  }))
}

function computeTier(score: number): RatingTier {
  if (score >= 8) return 'excellent'
  if (score >= 6) return 'good'
  if (score >= 4) return 'unsatisfactory'
  return 'notRecommended'
}

export function buildDuplicateClusters(servers: ServerNode[]): DuplicateCluster[] {
  const map = new Map<string, { countryCode: string; tags: string[]; claimed: Set<string> }>()
  for (const s of servers) {
    if (!s.resolvedIp) continue
    const entry = map.get(s.resolvedIp) || {
      countryCode: s.geo?.countryCode || '',
      tags: [],
      claimed: new Set<string>()
    }
    entry.tags.push(s.tag)
    if (s.claimedCountry) entry.claimed.add(s.claimedCountry.toUpperCase())
    map.set(s.resolvedIp, entry)
  }
  return Array.from(map.entries())
    .filter(([, v]) => v.tags.length > 1)
    .sort((a, b) => b[1].tags.length - a[1].tags.length)
    .map(([ip, v]) => {
      const claimedCountries = Array.from(v.claimed)
      const hasMultiCountryConflict = claimedCountries.length > 1
      const hasMismatchWithReal = Boolean(v.countryCode) && claimedCountries.some((cc) => !doesCountryMatchClaim(cc, v.countryCode))
      return {
        ip,
        countryCode: v.countryCode,
        count: v.tags.length,
        tags: v.tags,
        claimedCountries,
        hasMultiCountryConflict,
        hasMismatchWithReal
      }
    })
}

export async function runAnalysis(
  input: string,
  hwid: HwidConfig,
  options: OptionsConfig,
  onProgress: (state: ProgressState) => void,
  signal?: AbortSignal
): Promise<AnalysisReport> {
  onProgress({ phase: 'decoding', percent: 8, detail: '', doneCount: 0, totalCount: 0 })
  const decodedInput = decodeUserInput(input)

  let rawBody = ''
  let meta = createEmptyMeta()

  if (decodedInput.kind === 'url') {
    onProgress({ phase: 'fetching', percent: 16, detail: decodedInput.url, doneCount: 0, totalCount: 0 })
    const res = await fetchSubscription(decodedInput.url, hwid, options, signal)
    rawBody = res.body
    meta = res.meta
  } else {
    rawBody = decodedInput.text
  }

  onProgress({ phase: 'decoding', percent: 28, detail: '', doneCount: 0, totalCount: 0 })
  await nextFrame()

  onProgress({ phase: 'parsing', percent: 36, detail: '', doneCount: 0, totalCount: 0 })
  let parsed
  try {
    parsed = await parseSubscriptionPayload(rawBody)
  } catch {
    const reason = detectSubscriptionErrorReason(`${meta.announce}\n${rawBody}`)
    if (reason) {
      throw new AppError('SUB_ERROR', undefined, `${reason.key}|${reason.detail}`)
    }
    throw new AppError('DECRYPT_FAILED')
  }

  const allStubs = parsed.servers.length > 0 && parsed.servers.every(isStubServer)
  if (allStubs) {
    const combinedTags = parsed.servers.map((s) => s.tag).filter(Boolean).join('\n')
    const reason = detectSubscriptionErrorReason(`${combinedTags}\n${meta.announce}\n${meta.title}`)
    if (reason) {
      throw new AppError('SUB_ERROR', undefined, `${reason.key}|${reason.detail}`)
    }
    const readableTag = parsed.servers.map((s) => s.tag).find((t) => !isGenericStubTag(t))
    if (readableTag) {
      throw new AppError('SUB_ERROR', undefined, `raw|${cleanReasonText(readableTag)}`)
    }
    throw new AppError('DECRYPT_FAILED')
  }

  const total = parsed.servers.length
  await checkServersGeo(
    parsed.servers,
    (phase, done, totalCount) => {
      const base = phase === 'resolving' ? 42 : 66
      const span = phase === 'resolving' ? 22 : 24
      const pct = totalCount > 0 ? base + Math.round((done / totalCount) * span) : base + span
      onProgress({ phase, percent: pct, detail: `${done} / ${totalCount}`, doneCount: done, totalCount })
    },
    signal
  )

  onProgress({ phase: 'scoring', percent: 94, detail: '', doneCount: total, totalCount: total })
  await nextFrame()

  const servers = parsed.servers
  const matchedCount = servers.filter((s) => s.matchStatus === 'match').length
  const mismatchCount = servers.filter((s) => s.matchStatus === 'mismatch').length
  const unknownCount = servers.filter((s) => s.matchStatus === 'unknown').length
  const errorCount = servers.filter((s) => s.dnsFailed || s.geo?.isPrivate).length
  const redirectCount = servers.filter((s) => s.suspiciousRedirect).length
  const privateIpCount = servers.filter((s) => s.geo?.isPrivate).length
  const duplicateClusters = buildDuplicateClusters(servers)
  const uniqueIpCount = new Set(servers.map((s) => s.resolvedIp).filter(Boolean)).size
  const duplicateNodeCount = duplicateClusters.reduce((acc, c) => acc + c.count, 0)
  const multiCountryClusters = duplicateClusters.filter((c) => c.hasMultiCountryConflict)
  const multiCountryNodeCount = multiCountryClusters.reduce((acc, c) => acc + c.count, 0)
  const ruRedirectCount = servers.filter((s) => s.suspiciousRedirect && !s.geo?.isPrivate && ['RU', 'BY', 'CN', 'IR'].includes(s.geo?.countryCode || '')).length

  let score = 10
  const issues: AnalysisIssue[] = []

  const verifiable = matchedCount + mismatchCount
  if (mismatchCount > 0 && verifiable > 0) {
    const ratio = mismatchCount / verifiable
    score -= Math.min(4.2, ratio * 5.2)
    issues.push({
      id: 'mismatch',
      severity: ratio >= 0.35 ? 'critical' : 'warning',
      code: 'issueMismatch',
      params: { count: mismatchCount, total: verifiable }
    })
  } else if (verifiable > 0 && mismatchCount === 0) {
    issues.push({ id: 'all-match', severity: 'good', code: 'issueAllMatch' })
  }

  if (multiCountryClusters.length > 0) {
    score -= Math.min(2.6, 1.0 + multiCountryClusters.length * 0.45)
    issues.push({
      id: 'dup-multi',
      severity: 'critical',
      code: 'issueDupMultiCountry',
      params: { count: multiCountryClusters.length, nodes: multiCountryNodeCount }
    })
  }

  if (ruRedirectCount > 0) {
    score -= Math.min(3.0, 1.5 + ruRedirectCount * 0.25)
    issues.push({
      id: 'redirect-ru',
      severity: 'critical',
      code: 'issueRedirectRu',
      params: { count: ruRedirectCount }
    })
  }

  if (privateIpCount > 0) {
    score -= Math.min(2.5, 1.0 + privateIpCount * 0.3)
    issues.push({
      id: 'private-ip',
      severity: 'critical',
      code: 'issuePrivateIp',
      params: { count: privateIpCount }
    })
  }

  if (duplicateClusters.length > 0 && total > 1) {
    const dupRatio = (duplicateNodeCount - duplicateClusters.length) / total
    if (dupRatio > 0.2) {
      score -= Math.min(2.0, dupRatio * 2.6)
    }
    issues.push({
      id: 'duplicates',
      severity: dupRatio > 0.4 ? 'warning' : 'info',
      code: 'issueDuplicates',
      params: { nodes: duplicateNodeCount, clusters: duplicateClusters.length }
    })
  }

  const dnsFailCount = servers.filter((s) => s.dnsFailed).length
  if (dnsFailCount > 0) {
    const failRatio = dnsFailCount / Math.max(1, total)
    score -= Math.min(2.8, failRatio * 4.5)
    issues.push({
      id: 'dns-fail',
      severity: failRatio > 0.25 ? 'critical' : 'warning',
      code: 'issueDnsFail',
      params: { count: dnsFailCount }
    })
  }

  if (parsed.anatomy.insecureCount > 0) {
    score -= Math.min(1.6, (parsed.anatomy.insecureCount / Math.max(1, total)) * 2.4)
    issues.push({
      id: 'insecure',
      severity: 'warning',
      code: 'issueInsecure',
      params: { count: parsed.anatomy.insecureCount }
    })
  }

  if (parsed.anatomy.weakCipherCount > 0) {
    score -= Math.min(1.5, (parsed.anatomy.weakCipherCount / Math.max(1, total)) * 2.2)
    issues.push({
      id: 'weak-cipher',
      severity: 'warning',
      code: 'issueWeakCipher',
      params: { count: parsed.anatomy.weakCipherCount }
    })
  }

  if (parsed.anatomy.noneSecurityCount > 0 && parsed.anatomy.noneSecurityCount > total * 0.5) {
    score -= 0.7
    issues.push({
      id: 'no-tls',
      severity: 'info',
      code: 'issueNoTls',
      params: { count: parsed.anatomy.noneSecurityCount }
    })
  }

  if (parsed.anatomy.realityCount > 0) {
    score += 0.35
    issues.push({
      id: 'reality',
      severity: 'good',
      code: 'issueRealityGood',
      params: { count: parsed.anatomy.realityCount }
    })
  }

  if (parsed.balancers.length > 0) {
    issues.push({
      id: 'balancers',
      severity: 'good',
      code: 'issueBalancersGood',
      params: { count: parsed.balancers.length }
    })
  }

  if (parsed.format !== 'uri-list' && parsed.format !== 'wireguard' && parsed.format !== 'amneziawg' && !parsed.anatomy.hasDns) {
    score -= 0.4
    issues.push({ id: 'no-dns', severity: 'info', code: 'issueNoDns' })
  }

  if (parsed.format !== 'uri-list' && parsed.format !== 'wireguard' && parsed.format !== 'amneziawg' && !parsed.anatomy.hasGeoRules) {
    score -= 0.3
    issues.push({ id: 'no-geo', severity: 'info', code: 'issueNoGeoRules' })
  }

  if (meta.redirected) {
    issues.push({ id: 'http-redirect', severity: 'info', code: 'issueHttpRedirect' })
  }

  const finalScore = Math.max(1, Math.min(10, Math.round(score * 10) / 10))
  const tier = computeTier(finalScore)

  const claimedCountries = countStats(servers.map((s) => s.claimedCountry))
  const realCountries = countStats(servers.map((s) => (s.geo && !s.geo.isPrivate ? s.geo.countryCode : '')))
  const protocols = countNamed(servers.map((s) => s.protocol.toUpperCase()))
  const transports = countNamed(servers.map((s) => s.transport.toUpperCase()))

  onProgress({ phase: 'done', percent: 100, detail: '', doneCount: total, totalCount: total })

  return {
    id: `rep-${Date.now()}`,
    timestamp: Date.now(),
    format: parsed.format,
    score: finalScore,
    tier,
    meta,
    anatomy: parsed.anatomy,
    servers,
    balancers: parsed.balancers,
    issues,
    claimedCountries,
    realCountries,
    protocols,
    transports,
    duplicateClusters,
    totalServers: total,
    matchedCount,
    mismatchCount,
    unknownCount,
    errorCount,
    redirectCount,
    uniqueIpCount,
    duplicateNodeCount,
    multiCountryDupCount: multiCountryClusters.length,
    originalText: parsed.decodedText || rawBody,
    normalizedJson: parsed.rawNormalized
  }
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()))
}
