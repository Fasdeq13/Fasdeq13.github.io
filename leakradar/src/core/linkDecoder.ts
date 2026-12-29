import type { AppErrorCode } from '../types'

export class AppError extends Error {
  code: AppErrorCode
  status?: number
  detail?: string

  constructor(code: AppErrorCode, status?: number, detail?: string) {
    super(detail || code)
    this.code = code
    this.status = status
    this.detail = detail
  }
}

export type DecodedInput =
  | { kind: 'url'; url: string; original: string; scheme: string }
  | { kind: 'raw'; text: string; original: string }

const PROXY_URI_PREFIX = /^(vless|vmess|trojan|ss|ssr|hysteria2|hy2|hysteria|tuic|wireguard|wg|amneziawg|amnezia|awg|ag|vpn|socks|socks5|http):\/\//i

function extractEmbeddedUrl(rest: string): string | null {
  const candidates = [rest]
  try {
    candidates.push(decodeURIComponent(rest))
  } catch {
  }
  for (const cand of candidates) {
    const cleaned = cand.trim()
    const match = cleaned.match(/^(?:add|sub|import|subscribe|config|link)?\/?(https?:\/\/.+)$/i)
    if (match && match[1]) {
      return match[1].trim()
    }
    const qMatch = cleaned.match(/[?&]url=([^&]+)/i)
    if (qMatch && qMatch[1]) {
      try {
        const inner = decodeURIComponent(qMatch[1])
        if (/^https?:\/\//i.test(inner)) return inner.trim()
      } catch {
      }
    }
    if (/^https?:\/\//i.test(cleaned)) {
      return cleaned
    }
  }
  return null
}

function looksLikeBase64(input: string): boolean {
  const stripped = input.replace(/\s+/g, '')
  if (stripped.length < 16) return false
  return /^[A-Za-z0-9+/=_-]+$/.test(stripped)
}

export function base64ToBytes(input: string): Uint8Array | null {
  const clean = input.trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
  if (!clean || clean.length < 4 || /[^A-Za-z0-9+/=]/.test(clean)) return null
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4)
  try {
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i)
    }
    return bytes
  } catch {
    return null
  }
}

export function safeBase64Decode(input: string): string | null {
  const bytes = base64ToBytes(input)
  if (!bytes) return null
  try {
    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
    if (!decoded) return null
    const printable = decoded.replace(/[\x09\x0a\x0d\x20-\x7e\u0080-\uffff]/g, '')
    if (printable.length > decoded.length * 0.15) return null
    return decoded
  } catch {
    return null
  }
}

export async function decodeAmneziaVpnUri(uri: string): Promise<string | null> {
  const trimmed = uri.trim()
  const rest = trimmed.replace(/^(vpn|amnezia|amneziawg|awg|ag):\/\//i, '')
  if (!rest) return null
  const bytes = base64ToBytes(rest)
  if (bytes) {
    if (bytes.length > 6 && bytes[4] === 0x78 && typeof DecompressionStream !== 'undefined') {
      try {
        const ds = new DecompressionStream('deflate')
        const stream = new Blob([bytes.slice(4)]).stream().pipeThrough(ds)
        const text = await new Response(stream).text()
        if (text && text.trim()) return text.trim()
      } catch {
      }
    }
    if (bytes.length > 2 && bytes[0] === 0x78 && typeof DecompressionStream !== 'undefined') {
      try {
        const ds = new DecompressionStream('deflate')
        const stream = new Blob([bytes.slice()]).stream().pipeThrough(ds)
        const text = await new Response(stream).text()
        if (text && text.trim()) return text.trim()
      } catch {
      }
    }
    const plain = new TextDecoder('utf-8', { fatal: false }).decode(bytes).trim()
    if (plain && (plain.includes('[Interface]') || plain.startsWith('{') || plain.startsWith('['))) {
      return plain
    }
  }
  return null
}

export function safeBase64Encode(input: string): string {
  const bytes = new TextEncoder().encode(input)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

export function looksLikeWireGuardIni(input: string): boolean {
  return /\[Interface\]/i.test(input) && /\[Peer\]/i.test(input)
}

export function unwrapBase64Layers(raw: string): string {
  let current = raw.trim()
  for (let i = 0; i < 3; i++) {
    if (
      current.startsWith('{') ||
      current.startsWith('[') ||
      looksLikeWireGuardIni(current) ||
      /^(proxies|proxy-groups|port|mixed-port|dns|rules|outbounds|inbounds)\s*:/m.test(current)
    ) {
      return current
    }
    const lines = current.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    if (lines.length > 0 && lines.some((l) => PROXY_URI_PREFIX.test(l))) {
      return current
    }
    if (!looksLikeBase64(current)) {
      return current
    }
    const decoded = safeBase64Decode(current)
    if (!decoded || decoded === current) {
      return current
    }
    current = decoded.trim()
  }
  return current
}

export function decodeUserInput(input: string): DecodedInput {
  const trimmed = input.trim()
  if (!trimmed) {
    throw new AppError('INVALID_URL')
  }

  const lower = trimmed.toLowerCase()

  if (lower.startsWith('happ://')) {
    const rest = trimmed.slice(7)
    if (/^(crypt\d*|enc|encrypted|e)\//i.test(rest) || /^crypt/i.test(rest)) {
      throw new AppError('ENCRYPTED_HAPP')
    }
    const unwrapped = extractEmbeddedUrl(rest)
    if (!unwrapped) {
      throw new AppError('ENCRYPTED_HAPP')
    }
    return validateHttpUrl(unwrapped, trimmed, 'happ')
  }

  if (lower.startsWith('incy://')) {
    const rest = trimmed.slice(7)
    if (/^(crypt\d*|enc|encrypted|e)\//i.test(rest) || /^crypt/i.test(rest)) {
      throw new AppError('ENCRYPTED_INCY')
    }
    const unwrapped = extractEmbeddedUrl(rest)
    if (!unwrapped) {
      throw new AppError('ENCRYPTED_INCY')
    }
    return validateHttpUrl(unwrapped, trimmed, 'incy')
  }

  if (/^(clash|clashmeta|mihomo|v2rayng|v2rayn|shadowrocket|nekobox|sing-box):\/\//i.test(trimmed)) {
    const unwrapped = extractEmbeddedUrl(trimmed.slice(trimmed.indexOf('://') + 3))
    if (unwrapped) {
      return validateHttpUrl(unwrapped, trimmed, 'deeplink')
    }
    throw new AppError('INVALID_URL')
  }

  if (/^https?:\/\//i.test(trimmed) && !trimmed.includes('\n')) {
    return validateHttpUrl(trimmed, trimmed, 'http')
  }

  if (
    looksLikeWireGuardIni(trimmed) ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[') ||
    /^(proxies|proxy-groups|mixed-port|port|rules|dns|outbounds)\s*:/m.test(trimmed) ||
    trimmed.split(/\r?\n/).some((l) => PROXY_URI_PREFIX.test(l.trim())) ||
    looksLikeBase64(trimmed)
  ) {
    return { kind: 'raw', text: trimmed, original: trimmed }
  }

  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(trimmed)) {
    return validateHttpUrl(`https://${trimmed}`, trimmed, 'http')
  }

  throw new AppError('INVALID_URL')
}

function validateHttpUrl(urlStr: string, original: string, scheme: string): DecodedInput {
  let parsed: URL
  try {
    parsed = new URL(urlStr)
  } catch {
    throw new AppError('INVALID_URL')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AppError('INVALID_URL')
  }
  if (!parsed.hostname || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost' && !/^\d+\.\d+\.\d+\.\d+$/.test(parsed.hostname))) {
    throw new AppError('INVALID_URL')
  }
  return { kind: 'url', url: parsed.toString(), original, scheme }
}

export function decodeProfileTitle(raw: string): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  if (/^base64:/i.test(trimmed)) {
    const decoded = safeBase64Decode(trimmed.slice(7))
    if (decoded) return decoded.trim()
  }
  try {
    return decodeURIComponent(trimmed)
  } catch {
    return trimmed
  }
}

export function parseSubscriptionUserInfo(raw: string): { upload: number; download: number; total: number; expire: number } {
  const out = { upload: 0, download: 0, total: 0, expire: 0 }
  if (!raw) return out
  for (const part of raw.split(';')) {
    const [k, v] = part.split('=').map((s) => s.trim().toLowerCase())
    const num = Number(v)
    if (!Number.isFinite(num)) continue
    if (k === 'upload') out.upload = num
    else if (k === 'download') out.download = num
    else if (k === 'total') out.total = num
    else if (k === 'expire') out.expire = num
  }
  return out
}
