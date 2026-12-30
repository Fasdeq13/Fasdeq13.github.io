import type { HwidConfig, OptionsConfig, SubscriptionMeta } from '../types'
import { AppError, decodeProfileTitle, parseSubscriptionUserInfo, safeBase64Decode } from './linkDecoder'

export interface FetchResult {
  body: string
  meta: SubscriptionMeta
}

function isLocalhost(): boolean {
  if (typeof window === 'undefined') return false
  const h = window.location.hostname
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local') || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)
}

function buildRequestUrl(rawUrl: string, bypassCache: boolean): string {
  if (!bypassCache) return rawUrl
  try {
    const u = new URL(rawUrl)
    u.searchParams.set('_lr', String(Date.now()))
    return u.toString()
  } catch {
    return rawUrl
  }
}

function buildHeaders(hwid: HwidConfig, options: OptionsConfig): Record<string, string> {
  const headers: Record<string, string> = {
    accept: '*/*'
  }
  if (options.bypassCache) {
    headers['cache-control'] = 'no-cache'
  }
  if (!options.disableHwid) {
    headers['x-hwid'] = hwid.hwid.trim()
    headers['x-device-os'] = hwid.os
    headers['x-ver-os'] = hwid.osVersion
    headers['x-device-model'] = hwid.deviceModel
  }
  return headers
}

function buildMeta(sourceUrl: string, finalUrl: string, redirected: boolean, status: number, headers: Record<string, string>): SubscriptionMeta {
  const lower: Record<string, string> = {}
  for (const [k, v] of Object.entries(headers)) {
    lower[k.toLowerCase()] = v
  }
  const info = parseSubscriptionUserInfo(lower['subscription-userinfo'] || '')
  let title = decodeProfileTitle(lower['profile-title'] || '')
  if (!title && lower['content-disposition']) {
    const m = lower['content-disposition'].match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)/i)
    if (m && m[1]) {
      try {
        title = decodeURIComponent(m[1])
      } catch {
        title = m[1]
      }
    }
  }
  return {
    title,
    upload: info.upload,
    download: info.download,
    total: info.total,
    expire: info.expire,
    updateInterval: lower['profile-update-interval'] || '',
    supportUrl: lower['support-url'] || '',
    webPageUrl: lower['profile-web-page-url'] || '',
    announce: decodeProfileTitle(lower['announce'] || ''),
    sourceUrl,
    finalUrl: finalUrl || sourceUrl,
    redirected: redirected || (Boolean(finalUrl) && finalUrl !== sourceUrl),
    httpStatus: status
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number, externalSignal?: AbortSignal): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const onAbort = () => controller.abort()
  externalSignal?.addEventListener('abort', onAbort, { once: true })
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
    externalSignal?.removeEventListener('abort', onAbort)
  }
}

function unwrapDataUri(raw: string): string {
  const m = raw.match(/^data:[^;]+;base64,(.+)$/i)
  if (!m || !m[1]) return raw
  return safeBase64Decode(m[1]) || raw
}

async function fetchViaAllOrigins(endpoint: string, rawUrl: string, targetUrl: string, signal?: AbortSignal): Promise<FetchResult | null> {
  try {
    const res = await fetchWithTimeout(
      `${endpoint}/get?url=${encodeURIComponent(targetUrl)}`,
      { method: 'GET' },
      14000,
      signal
    )
    if (!res.ok) return null
    const data = await res.json() as {
      contents?: string | null
      status?: { url?: string; http_code?: number; content_type?: string }
    }
    const realStatus = data.status?.http_code ?? 0
    if (realStatus >= 400 && realStatus < 500) {
      throw new AppError('HTTP_ERROR', realStatus, String(realStatus))
    }
    if (realStatus < 400 && typeof data.contents === 'string' && data.contents.trim()) {
      const finalUrl = data.status?.url || rawUrl
      const body = unwrapDataUri(data.contents)
      if (!body.trim()) return null
      return {
        body,
        meta: buildMeta(rawUrl, finalUrl, finalUrl !== rawUrl, realStatus || 200, headersToRecord(res.headers))
      }
    }
    return null
  } catch (err) {
    if (err instanceof AppError && err.code === 'HTTP_ERROR') {
      throw err
    }
    return null
  }
}

function headersToRecord(h: Headers): Record<string, string> {
  const out: Record<string, string> = {}
  h.forEach((v, k) => {
    out[k.toLowerCase()] = v
  })
  return out
}

export async function fetchSubscription(
  rawUrl: string,
  hwid: HwidConfig,
  options: OptionsConfig,
  signal?: AbortSignal
): Promise<FetchResult> {
  const targetUrl = buildRequestUrl(rawUrl, options.bypassCache)
  const headers = buildHeaders(hwid, options)

  if (isLocalhost()) {
    try {
      const proxyHeaders: Record<string, string> = {
        ...headers,
        'x-lr-tls': options.tls13Only ? '1.3' : '1.2'
      }
      if (hwid.userAgent.trim()) {
        proxyHeaders['x-lr-ua'] = hwid.userAgent.trim()
      }
      const res = await fetchWithTimeout(
        `/__lr_proxy?url=${encodeURIComponent(targetUrl)}`,
        { method: 'GET', headers: proxyHeaders },
        22000,
        signal
      )
      const contentType = res.headers.get('content-type') || ''
      if (contentType.includes('application/json')) {
        const data = await res.json() as {
          status?: number
          url?: string
          redirected?: boolean
          headers?: Record<string, string>
          body?: string
          error?: string
          errorCode?: string
          tlsVersion?: string
        }
        const status = data.status ?? res.status
        if (data.errorCode === 'TLS_ERROR') {
          throw new AppError('TLS_ERROR', status, data.tlsVersion || (options.tls13Only ? 'TLS 1.3' : 'TLS 1.2'))
        }
        if (status >= 400 || typeof data.body !== 'string') {
          throw new AppError('HTTP_ERROR', status, data.error || String(status))
        }
        if (!data.body.trim()) {
          throw new AppError('EMPTY_RESPONSE', status)
        }
        return {
          body: data.body,
          meta: buildMeta(rawUrl, data.url || rawUrl, Boolean(data.redirected), status, data.headers || {})
        }
      }
    } catch (err) {
      if (err instanceof AppError) throw err
    }
  }

  try {
    const res = await fetchWithTimeout(targetUrl, { method: 'GET', headers, redirect: 'follow' }, 14000, signal)
    if (!res.ok) {
      throw new AppError('HTTP_ERROR', res.status, String(res.status))
    }
    const body = await res.text()
    if (!body.trim()) {
      throw new AppError('EMPTY_RESPONSE', res.status)
    }
    return {
      body,
      meta: buildMeta(rawUrl, res.url, res.redirected, res.status, headersToRecord(res.headers))
    }
  } catch (err) {
    if (err instanceof AppError && err.code === 'HTTP_ERROR') {
      throw err
    }
    if (!options.useCorsProxy) {
      throw new AppError('NETWORK_ERROR')
    }
  }

  try {
    const simpleRes = await fetchWithTimeout(targetUrl, { method: 'GET', redirect: 'follow' }, 12000, signal)
    if (simpleRes.ok) {
      const body = await simpleRes.text()
      if (body.trim()) {
        return {
          body,
          meta: buildMeta(rawUrl, simpleRes.url, simpleRes.redirected, simpleRes.status, headersToRecord(simpleRes.headers))
        }
      }
    }
  } catch {
  }

  const origins = [
    'https://allorigins.hexlet.app',
    'https://api.allorigins.win'
  ]

  for (const origin of origins) {
    if (signal?.aborted) throw new AppError('CORS_BLOCKED', undefined, rawUrl)
    const viaGet = await fetchViaAllOrigins(origin, rawUrl, targetUrl, signal)
    if (viaGet) return viaGet
    try {
      const res = await fetchWithTimeout(`${origin}/raw?url=${encodeURIComponent(targetUrl)}`, { method: 'GET' }, 12000, signal)
      if (!res.ok) continue
      const body = unwrapDataUri(await res.text())
      if (!body.trim()) continue
      return {
        body,
        meta: buildMeta(rawUrl, rawUrl, false, res.status, headersToRecord(res.headers))
      }
    } catch {
      continue
    }
  }

  throw new AppError('CORS_BLOCKED', undefined, rawUrl)
}

export function createEmptyMeta(): SubscriptionMeta {
  return {
    title: '',
    upload: 0,
    download: 0,
    total: 0,
    expire: 0,
    updateInterval: '',
    supportUrl: '',
    webPageUrl: '',
    announce: '',
    sourceUrl: '',
    finalUrl: '',
    redirected: false,
    httpStatus: 0
  }
}
