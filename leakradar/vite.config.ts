import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import http from 'node:http'
import https from 'node:https'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { TLSSocket } from 'node:tls'

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  return Buffer.concat(chunks).toString('utf8')
}

interface HttpResult {
  status: number
  url: string
  redirected: boolean
  headers: Record<string, string>
  body: string
  tlsVersion: string
}

function isTlsError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { code?: string; message?: string }
  const code = String(e.code || '')
  const msg = String(e.message || '')
  return /ERR_SSL|EPROTO|CERT_|UNABLE_TO_VERIFY|SELF_SIGNED|TLS|SSL/i.test(`${code} ${msg}`)
}

function requestWithTls(
  targetUrl: string,
  headers: Record<string, string>,
  tlsMode: '1.2' | '1.3',
  redirectsLeft = 5,
  originalUrl = targetUrl
): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    let parsed: URL
    try {
      parsed = new URL(targetUrl)
    } catch (err) {
      reject(err)
      return
    }
    const isHttps = parsed.protocol === 'https:'
    const client = isHttps ? https : http
    const options: https.RequestOptions = {
      protocol: parsed.protocol,
      hostname: parsed.hostname,
      port: parsed.port || (isHttps ? 443 : 80),
      path: `${parsed.pathname}${parsed.search}`,
      method: 'GET',
      headers,
      timeout: 18000
    }
    if (isHttps) {
      if (tlsMode === '1.3') {
        options.minVersion = 'TLSv1.3'
        options.maxVersion = 'TLSv1.3'
      } else {
        options.minVersion = 'TLSv1.2'
      }
    }

    const req = client.request(options, (upRes) => {
      const status = upRes.statusCode || 0
      const loc = upRes.headers.location
      if (loc && [301, 302, 303, 307, 308].includes(status) && redirectsLeft > 0) {
        upRes.resume()
        const nextUrl = new URL(loc, parsed).toString()
        requestWithTls(nextUrl, headers, tlsMode, redirectsLeft - 1, originalUrl).then(resolve, reject)
        return
      }
      const chunks: Buffer[] = []
      let tlsVersion = ''
      const sock = upRes.socket as TLSSocket | null
      if (isHttps && sock && typeof sock.getProtocol === 'function') {
        tlsVersion = sock.getProtocol() || ''
      }
      upRes.on('data', (chunk) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      })
      upRes.on('end', () => {
        const exposeHeaders = [
          'subscription-userinfo',
          'profile-title',
          'profile-update-interval',
          'support-url',
          'profile-web-page-url',
          'content-disposition',
          'content-type',
          'announce'
        ]
        const headersOut: Record<string, string> = {}
        for (const name of exposeHeaders) {
          const val = upRes.headers[name]
          if (typeof val === 'string' && val) headersOut[name] = val
          else if (Array.isArray(val) && val.length) headersOut[name] = val.join(', ')
        }
        if (tlsVersion) headersOut['x-tls-version'] = tlsVersion
        resolve({
          status,
          url: targetUrl,
          redirected: targetUrl !== originalUrl,
          headers: headersOut,
          body: Buffer.concat(chunks).toString('utf8'),
          tlsVersion
        })
      })
      upRes.on('error', reject)
    })

    req.on('timeout', () => {
      req.destroy(new Error('REQUEST_TIMEOUT'))
    })
    req.on('error', reject)
    req.end()
  })
}

interface GeoVote {
  source: string
  countryCode: string
  countryName: string
  city: string
  isp: string
  asn: string
  org: string
  hosting: boolean
  proxy: boolean
}

async function fetchJson(url: string, timeoutMs = 5500): Promise<Record<string, unknown> | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) return null
    return await res.json() as Record<string, unknown>
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function resolveOneIp(ip: string) {
  const [ipinfo, geojs] = await Promise.all([
    fetchJson(`https://ipinfo.io/${encodeURIComponent(ip)}/json`),
    fetchJson(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`)
  ])

  const votes: GeoVote[] = []

  if (ipinfo && typeof ipinfo.country === 'string' && ipinfo.country.length === 2) {
    const orgRaw = typeof ipinfo.org === 'string' ? ipinfo.org : ''
    const asnMatch = orgRaw.match(/^(AS\d+)\s*(.*)$/)
    votes.push({
      source: 'ipinfo',
      countryCode: ipinfo.country.toUpperCase(),
      countryName: ipinfo.country.toUpperCase(),
      city: typeof ipinfo.city === 'string' ? ipinfo.city : '',
      isp: asnMatch ? asnMatch[2] : orgRaw,
      asn: asnMatch ? asnMatch[1] : '',
      org: orgRaw,
      hosting: false,
      proxy: false
    })
  }

  if (geojs && typeof geojs.country_code === 'string' && geojs.country_code.length === 2) {
    const orgRaw = typeof geojs.organization_name === 'string' ? geojs.organization_name : ''
    votes.push({
      source: 'geojs',
      countryCode: geojs.country_code.toUpperCase(),
      countryName: typeof geojs.country === 'string' ? geojs.country : geojs.country_code.toUpperCase(),
      city: typeof geojs.city === 'string' ? geojs.city : '',
      isp: orgRaw,
      asn: geojs.asn ? `AS${geojs.asn}` : '',
      org: orgRaw,
      hosting: false,
      proxy: false
    })
  }

  const agreed = votes.length >= 2 && votes[0].countryCode === votes[1].countryCode

  if (!agreed) {
    const ipwho = await fetchJson(`https://ipwho.is/${encodeURIComponent(ip)}`)
    if (ipwho && ipwho.success !== false && typeof ipwho.country_code === 'string' && ipwho.country_code.length === 2) {
      const conn = (ipwho.connection && typeof ipwho.connection === 'object') ? (ipwho.connection as Record<string, unknown>) : {}
      votes.push({
        source: 'ipwho',
        countryCode: ipwho.country_code.toUpperCase(),
        countryName: typeof ipwho.country === 'string' ? ipwho.country : ipwho.country_code.toUpperCase(),
        city: typeof ipwho.city === 'string' ? ipwho.city : '',
        isp: typeof conn.isp === 'string' ? conn.isp : '',
        asn: conn.asn ? `AS${conn.asn}` : '',
        org: typeof conn.org === 'string' ? conn.org : '',
        hosting: conn.type === 'hosting',
        proxy: false
      })
    }
  }

  if (!votes.length) return null

  const tally = new Map<string, number>()
  for (const v of votes) {
    tally.set(v.countryCode, (tally.get(v.countryCode) || 0) + 1)
  }

  const sorted = Array.from(tally.entries()).sort((a, b) => b[1] - a[1])
  let winnerCode = sorted[0][0]
  let conflictCode = ''

  if (sorted.length > 1 && sorted[0][1] === sorted[1][1]) {
    const rdap = await fetchJson(`https://rdap.db.ripe.net/ip/${encodeURIComponent(ip)}`, 4500)
    const rCode = typeof rdap?.country === 'string' ? rdap.country.toUpperCase() : ''
    if (rCode && rCode.length === 2) {
      winnerCode = rCode
      votes.push({
        source: 'ripe',
        countryCode: rCode,
        countryName: rCode,
        city: '',
        isp: '',
        asn: '',
        org: '',
        hosting: false,
        proxy: false
      })
    }
    conflictCode = sorted.find(([c]) => c !== winnerCode)?.[0] || ''
  } else if (sorted.length > 1) {
    conflictCode = sorted[1][0]
  }

  const best = votes.find((v) => v.countryCode === winnerCode && v.city) || votes.find((v) => v.countryCode === winnerCode) || votes[0]
  const ispBest = votes.find((v) => v.isp) || best
  const asnBest = votes.find((v) => v.asn) || best
  const hosting = votes.some((v) => v.hosting)

  return {
    query: ip,
    countryCode: winnerCode,
    country: best.countryName || winnerCode,
    city: best.city,
    isp: ispBest.isp || ispBest.org,
    org: ispBest.org || ispBest.isp,
    asn: asnBest.asn,
    hosting,
    source: votes.map((v) => v.source).join('+'),
    conflictCode
  }
}

function leakRadarProxy(): Plugin {
  const handleSub = async (req: IncomingMessage, res: ServerResponse) => {
    const parsed = new URL(req.url || '/', 'http://127.0.0.1')
    const target = parsed.searchParams.get('url')
    if (!target || !/^https?:\/\//i.test(target)) {
      res.statusCode = 400
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ error: 'INVALID_URL' }))
      return
    }
    const forwardHeaders: Record<string, string> = {}
    const allow = ['user-agent', 'x-hwid', 'x-device-os', 'x-ver-os', 'x-device-model', 'x-device-locale', 'accept', 'cache-control']
    for (const key of allow) {
      const val = req.headers[key]
      if (typeof val === 'string' && val.trim()) {
        forwardHeaders[key] = val
      }
    }
    const uaOverride = req.headers['x-lr-ua']
    if (typeof uaOverride === 'string' && uaOverride.trim()) {
      forwardHeaders['user-agent'] = uaOverride
    }
    const tlsHeader = req.headers['x-lr-tls']
    const tlsMode: '1.2' | '1.3' = tlsHeader === '1.3' ? '1.3' : '1.2'

    try {
      const result = await requestWithTls(target, forwardHeaders, tlsMode)
      res.statusCode = result.status
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify(result))
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'FETCH_FAILED'
      console.error('[__lr_proxy]', target, msg)
      res.statusCode = 502
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      const tlsErr = isTlsError(err)
      res.end(JSON.stringify({
        status: 502,
        errorCode: tlsErr ? 'TLS_ERROR' : 'FETCH_FAILED',
        tlsVersion: tlsMode === '1.3' ? 'TLSv1.3' : 'TLSv1.2',
        error: msg
      }))
    }
  }

  const handleGeo = async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    if (req.method !== 'POST') {
      res.statusCode = 405
      res.end(JSON.stringify({ error: 'METHOD_NOT_ALLOWED' }))
      return
    }
    try {
      const raw = await readBody(req)
      const payload = JSON.parse(raw) as { ips?: string[] }
      const ips = Array.isArray(payload.ips)
        ? payload.ips.filter((x) => typeof x === 'string' && x.length >= 3 && x.length <= 45).slice(0, 60)
        : []
      if (!ips.length) {
        res.statusCode = 200
        res.end(JSON.stringify({ results: [] }))
        return
      }
      const results: Array<Record<string, unknown>> = []
      let idx = 0
      const workers = Array.from({ length: Math.min(8, ips.length) }, async () => {
        while (idx < ips.length) {
          const ip = ips[idx++]
          const resolved = await resolveOneIp(ip)
          if (resolved) results.push(resolved)
        }
      })
      await Promise.all(workers)
      res.statusCode = 200
      res.end(JSON.stringify({ results }))
    } catch {
      res.statusCode = 502
      res.end(JSON.stringify({ results: [] }))
    }
  }

  return {
    name: 'leakradar-proxy',
    configureServer(server) {
      server.middlewares.use('/__lr_proxy', (req, res) => {
        void handleSub(req, res)
      })
      server.middlewares.use('/__lr_geo', (req, res) => {
        void handleGeo(req, res)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use('/__lr_proxy', (req, res) => {
        void handleSub(req, res)
      })
      server.middlewares.use('/__lr_geo', (req, res) => {
        void handleGeo(req, res)
      })
    }
  }
}

export default defineConfig({
  base: './',
  plugins: [vue(), leakRadarProxy()],
  server: {
    port: 5173,
    host: true
  },
  build: {
    target: 'es2020',
    minify: 'esbuild',
    chunkSizeWarningLimit: 700
  }
})
