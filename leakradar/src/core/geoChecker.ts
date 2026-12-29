import type { GeoInfo, ServerNode } from '../types'
import { doesCountryMatchClaim } from '../data/countries'

const dnsCache = new Map<string, { ips: string[]; cnames: string[] }>()
const geoCache = new Map<string, GeoInfo>()

const IPV4_RX = /^(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}$/
const IPV6_RX = /^[0-9a-fA-F:]+$/
const ANYCAST_RX = /cloudflare|fastly|akamai|cloudfront|gcore|bunnycdn|cdn77|imperva|incapsula/i
const HOSTING_RX = /hetzner|digitalocean|ovh|linode|vultr|amazon|aws|google|azure|oracle|contabo|aeza|selectel|timeweb|cloudflare|akamai|fastly|datacamp|m247|choopa|kamatera|hostinger|pq\.hosting|stark|melbicom|servercore|scaleway|upcloud|leaseweb|quadranet|cogent|h1cloud|play2go|vdska/i

function isLocalhost(): boolean {
  if (typeof window === 'undefined') return false
  const h = window.location.hostname
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local') || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)
}

export function isIpAddress(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, '').trim()
  return IPV4_RX.test(clean) || (clean.includes(':') && IPV6_RX.test(clean))
}

export function isPrivateIp(ip: string): boolean {
  if (!ip) return true
  const lower = ip.toLowerCase()
  if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) return true
  if (!IPV4_RX.test(ip)) return false
  const [a, b] = ip.split('.').map(Number)
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a >= 224) return true
  return false
}

async function fetchJsonTimeout(url: string, init: RequestInit, timeoutMs: number, signal?: AbortSignal): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort, { once: true })
  try {
    const res = await fetch(url, { ...init, signal: controller.signal })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

async function resolveDns(host: string, signal?: AbortSignal): Promise<{ ips: string[]; cnames: string[] }> {
  const clean = host.toLowerCase().trim()
  if (isIpAddress(clean)) {
    return { ips: [clean], cnames: [] }
  }
  const cached = dnsCache.get(clean)
  if (cached) return cached

  const endpoints = [
    { url: `https://dns.google/resolve?name=${encodeURIComponent(clean)}&type=A`, headers: { accept: 'application/json' } },
    { url: `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(clean)}&type=A`, headers: { accept: 'application/dns-json' } }
  ]

  for (const ep of endpoints) {
    if (signal?.aborted) break
    const data = await fetchJsonTimeout(ep.url, { headers: ep.headers }, 6000, signal) as { Answer?: Array<{ type: number; data: string }> } | null
    if (!data || !Array.isArray(data.Answer)) continue
    const ips: string[] = []
    const cnames: string[] = []
    for (const ans of data.Answer) {
      if (ans.type === 1 && IPV4_RX.test(ans.data)) ips.push(ans.data)
      else if (ans.type === 5 && ans.data) cnames.push(ans.data.replace(/\.$/, ''))
    }
    if (ips.length > 0) {
      const result = { ips, cnames }
      dnsCache.set(clean, result)
      return result
    }
  }

  const empty = { ips: [], cnames: [] }
  dnsCache.set(clean, empty)
  return empty
}

async function fetchLocalGeoBatch(ips: string[], signal?: AbortSignal): Promise<Map<string, GeoInfo>> {
  const out = new Map<string, GeoInfo>()
  if (!isLocalhost() || !ips.length) return out

  for (let i = 0; i < ips.length; i += 40) {
    if (signal?.aborted) break
    const chunk = ips.slice(i, i + 40)
    const data = await fetchJsonTimeout(
      '/__lr_geo',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ips: chunk })
      },
      18000,
      signal
    ) as {
      results?: Array<{
        query?: string
        countryCode?: string
        country?: string
        city?: string
        isp?: string
        org?: string
        asn?: string
        hosting?: boolean
        source?: string
        conflictCode?: string
      }>
    } | null

    if (!data || !Array.isArray(data.results)) continue
    for (const r of data.results) {
      if (!r.query || !r.countryCode) continue
      const ispText = `${r.isp || ''} ${r.org || ''} ${r.asn || ''}`
      out.set(r.query, {
        ip: r.query,
        countryCode: r.countryCode.toUpperCase(),
        countryName: r.country || r.countryCode,
        city: r.city || '',
        isp: r.isp || r.org || '',
        asn: r.asn || '',
        org: r.org || '',
        hosting: Boolean(r.hosting) || HOSTING_RX.test(ispText),
        proxy: ANYCAST_RX.test(ispText),
        anycast: ANYCAST_RX.test(ispText),
        isPrivate: false,
        source: r.source || 'consensus',
        conflictCode: r.conflictCode || ''
      })
    }
  }
  return out
}

interface SingleVote {
  source: string
  countryCode: string
  countryName: string
  city: string
  isp: string
  asn: string
  org: string
  hosting: boolean
}

async function lookupGeoConsensus(ip: string, signal?: AbortSignal): Promise<GeoInfo | null> {
  const [ipinfoRaw, geojsRaw] = await Promise.all([
    fetchJsonTimeout(`https://ipinfo.io/${encodeURIComponent(ip)}/json`, {}, 5500, signal),
    fetchJsonTimeout(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, {}, 5500, signal)
  ])

  const votes: SingleVote[] = []

  const ipinfo = ipinfoRaw as { country?: string; city?: string; org?: string } | null
  if (ipinfo && typeof ipinfo.country === 'string' && ipinfo.country.length === 2) {
    const orgRaw = ipinfo.org || ''
    const m = orgRaw.match(/^(AS\d+)\s*(.*)$/)
    votes.push({
      source: 'ipinfo',
      countryCode: ipinfo.country.toUpperCase(),
      countryName: ipinfo.country.toUpperCase(),
      city: ipinfo.city || '',
      isp: m ? m[2] : orgRaw,
      asn: m ? m[1] : '',
      org: orgRaw,
      hosting: HOSTING_RX.test(orgRaw)
    })
  }

  const geojs = geojsRaw as { country_code?: string; country?: string; city?: string; organization_name?: string; asn?: number } | null
  if (geojs && typeof geojs.country_code === 'string' && geojs.country_code.length === 2) {
    const org = geojs.organization_name || ''
    votes.push({
      source: 'geojs',
      countryCode: geojs.country_code.toUpperCase(),
      countryName: geojs.country || geojs.country_code.toUpperCase(),
      city: geojs.city || '',
      isp: org,
      asn: geojs.asn ? `AS${geojs.asn}` : '',
      org,
      hosting: HOSTING_RX.test(org)
    })
  }

  const agreed = votes.length >= 2 && votes[0].countryCode === votes[1].countryCode
  if (!agreed && !signal?.aborted) {
    const ipwho = await fetchJsonTimeout(`https://ipwho.is/${encodeURIComponent(ip)}`, {}, 5500, signal) as {
      success?: boolean
      country_code?: string
      country?: string
      city?: string
      connection?: { isp?: string; asn?: number; org?: string; type?: string }
    } | null
    if (ipwho && ipwho.success !== false && ipwho.country_code) {
      const ispText = `${ipwho.connection?.isp || ''} ${ipwho.connection?.org || ''}`
      votes.push({
        source: 'ipwho',
        countryCode: ipwho.country_code.toUpperCase(),
        countryName: ipwho.country || ipwho.country_code.toUpperCase(),
        city: ipwho.city || '',
        isp: ipwho.connection?.isp || '',
        asn: ipwho.connection?.asn ? `AS${ipwho.connection.asn}` : '',
        org: ipwho.connection?.org || '',
        hosting: ipwho.connection?.type === 'hosting' || HOSTING_RX.test(ispText)
      })
    }
  }

  if (!votes.length) return null

  const tally = new Map<string, number>()
  for (const v of votes) {
    tally.set(v.countryCode, (tally.get(v.countryCode) || 0) + 1)
  }
  const sorted = Array.from(tally.entries()).sort((a, b) => b[1] - a[1])
  const winnerCode = sorted[0][0]
  const conflictCode = sorted.length > 1 ? sorted[1][0] : ''
  const best = votes.find((v) => v.countryCode === winnerCode && v.city) || votes.find((v) => v.countryCode === winnerCode) || votes[0]
  const ispBest = votes.find((v) => v.isp) || best
  const asnBest = votes.find((v) => v.asn) || best
  const ispText = `${ispBest.isp} ${ispBest.org} ${asnBest.asn}`

  return {
    ip,
    countryCode: winnerCode,
    countryName: best.countryName || winnerCode,
    city: best.city,
    isp: ispBest.isp || ispBest.org,
    asn: asnBest.asn,
    org: ispBest.org || ispBest.isp,
    hosting: votes.some((v) => v.hosting) || HOSTING_RX.test(ispText),
    proxy: ANYCAST_RX.test(ispText),
    anycast: ANYCAST_RX.test(ispText),
    isPrivate: false,
    source: votes.map((v) => v.source).join('+'),
    conflictCode
  }
}

async function runPool<T>(items: T[], concurrency: number, worker: (item: T) => Promise<void>, signal?: AbortSignal) {
  let cursor = 0
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      if (signal?.aborted) return
      const idx = cursor++
      await worker(items[idx])
    }
  })
  await Promise.all(runners)
}

const RESTRICTED_DEST = new Set(['RU', 'BY', 'CN', 'IR'])

export async function checkServersGeo(
  servers: ServerNode[],
  onProgress: (phase: 'resolving' | 'geo', done: number, total: number) => void,
  signal?: AbortSignal
): Promise<void> {
  const uniqueHosts = Array.from(new Set(servers.map((s) => s.host.toLowerCase().trim()).filter(Boolean)))
  const cappedHosts = uniqueHosts.slice(0, 260)
  let dnsDone = 0
  onProgress('resolving', 0, cappedHosts.length)

  const hostDnsMap = new Map<string, { ips: string[]; cnames: string[] }>()
  await runPool(
    cappedHosts,
    14,
    async (host) => {
      const res = await resolveDns(host, signal)
      hostDnsMap.set(host, res)
      dnsDone++
      onProgress('resolving', dnsDone, cappedHosts.length)
    },
    signal
  )

  const uniqueIpsSet = new Set<string>()
  for (const s of servers) {
    const dns = hostDnsMap.get(s.host.toLowerCase().trim())
    if (!dns) continue
    if (dns.ips.length > 0) {
      s.resolvedIp = dns.ips[0]
      s.allIps = dns.ips
      s.cnameChain = dns.cnames
      s.dnsFailed = false
      uniqueIpsSet.add(dns.ips[0])
    } else {
      s.dnsFailed = true
      s.matchStatus = 'error'
    }
  }

  const uniqueIps = Array.from(uniqueIpsSet).slice(0, 260)
  onProgress('geo', 0, uniqueIps.length)

  const ipGeoMap = new Map<string, GeoInfo | null>()
  const missing: string[] = []

  for (const ip of uniqueIps) {
    if (isPrivateIp(ip)) {
      ipGeoMap.set(ip, {
        ip,
        countryCode: '',
        countryName: 'LAN',
        city: '',
        isp: 'Private Network',
        asn: '',
        org: '',
        hosting: false,
        proxy: false,
        anycast: false,
        isPrivate: true,
        source: 'local',
        conflictCode: ''
      })
      continue
    }
    const cached = geoCache.get(ip)
    if (cached) {
      ipGeoMap.set(ip, cached)
    } else {
      missing.push(ip)
    }
  }

  const batchResult = await fetchLocalGeoBatch(missing, signal)
  for (const [ip, info] of batchResult.entries()) {
    ipGeoMap.set(ip, info)
    geoCache.set(ip, info)
  }

  let geoDone = uniqueIps.length - missing.length + batchResult.size
  onProgress('geo', geoDone, uniqueIps.length)

  const stillMissing = missing.filter((ip) => !batchResult.has(ip))
  await runPool(
    stillMissing,
    6,
    async (ip) => {
      const info = await lookupGeoConsensus(ip, signal)
      ipGeoMap.set(ip, info)
      if (info) geoCache.set(ip, info)
      geoDone++
      onProgress('geo', geoDone, uniqueIps.length)
    },
    signal
  )

  const ipCountMap = new Map<string, number>()
  for (const s of servers) {
    if (s.resolvedIp) {
      ipCountMap.set(s.resolvedIp, (ipCountMap.get(s.resolvedIp) || 0) + 1)
    }
  }

  for (const s of servers) {
    s.duplicateIpCount = s.resolvedIp ? (ipCountMap.get(s.resolvedIp) || 1) : 1
    if (!s.resolvedIp) {
      if (s.dnsFailed) s.matchStatus = 'error'
      continue
    }
    const geo = ipGeoMap.get(s.resolvedIp) ?? null
    s.geo = geo
    if (!geo) {
      s.matchStatus = 'unknown'
      continue
    }
    if (geo.isPrivate) {
      s.matchStatus = 'error'
      s.suspiciousRedirect = true
      s.redirectLabel = `${s.claimedCountry || '??'} → LAN`
      continue
    }
    const actual = geo.countryCode.toUpperCase()
    const claimed = s.claimedCountry.toUpperCase()
    if (!claimed) {
      s.matchStatus = 'unknown'
    } else if (doesCountryMatchClaim(claimed, actual)) {
      s.matchStatus = 'match'
    } else {
      s.matchStatus = 'mismatch'
      if (!RESTRICTED_DEST.has(claimed) && RESTRICTED_DEST.has(actual)) {
        s.suspiciousRedirect = true
        s.redirectLabel = `${claimed} → ${actual}`
      } else if (s.cnameChain.length > 0) {
        s.suspiciousRedirect = true
        s.redirectLabel = `${claimed} → ${actual}`
      }
    }
  }
}
