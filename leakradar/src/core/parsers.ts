import yaml from 'js-yaml'
import type { BalancerGroup, ConfigAnatomy, ConfigFormat, ServerNode } from '../types'
import { extractClaimedCountry } from '../data/countries'
import { decodeAmneziaVpnUri, looksLikeWireGuardIni, safeBase64Decode, safeBase64Encode, unwrapBase64Layers } from './linkDecoder'

export interface ParsedConfig {
  format: ConfigFormat
  servers: ServerNode[]
  balancers: BalancerGroup[]
  anatomy: ConfigAnatomy
  rawNormalized: Record<string, unknown>
  decodedText: string
}

const WEAK_CIPHERS = new Set([
  'none',
  'null',
  'plain',
  'rc4',
  'rc4-md5',
  'aes-128-cfb',
  'aes-192-cfb',
  'aes-256-cfb',
  'aes-128-ctr',
  'aes-256-ctr',
  'chacha20',
  'salsa20',
  'des-cfb',
  'bf-cfb'
])

const IGNORED_XRAY_PROTOCOLS = new Set(['freedom', 'blackhole', 'dns', 'loopback', 'dokodemo-door'])
const IGNORED_MIHOMO_TYPES = new Set(['direct', 'reject', 'reject-drop', 'compatible', 'pass', 'dns'])
const AWG_KEYS = new Set(['jc', 'jmin', 'jmax', 's1', 's2', 's3', 's4', 'h1', 'h2', 'h3', 'h4', 'i1', 'i2', 'i3', 'i4', 'i5'])

function makeEmptyAnatomy(format: ConfigFormat): ConfigAnatomy {
  return {
    format,
    hasBalancers: false,
    hasDns: false,
    dnsServers: [],
    hasFakeDns: false,
    hasSniffer: false,
    hasTun: false,
    inbounds: [],
    routingRuleCount: 0,
    directRuleCount: 0,
    blockRuleCount: 0,
    proxyRuleCount: 0,
    hasGeoRules: false,
    hasPrivateBypass: false,
    tlsCount: 0,
    realityCount: 0,
    noneSecurityCount: 0,
    insecureCount: 0,
    weakCipherCount: 0,
    hasObservatory: false,
    ruleProviders: [],
    proxyProviders: [],
    outboundsIgnored: [],
    sampleRules: [],
    wgParams: {}
  }
}

function asObj(val: unknown): Record<string, unknown> | null {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as Record<string, unknown>) : null
}

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : typeof val === 'number' || typeof val === 'boolean' ? String(val) : fallback
}

function asNum(val: unknown, fallback = 0): number {
  const n = Number(val)
  return Number.isFinite(n) ? n : fallback
}

function asBool(val: unknown): boolean {
  return val === true || val === 'true' || val === 1 || val === '1'
}

function createNode(partial: {
  index: number
  tag: string
  protocol: string
  host: string
  port: number
  security?: string
  transport?: string
  sni?: string
  flow?: string
  cipher?: string
  insecure?: boolean
  uri?: string
  raw: Record<string, unknown>
}): ServerNode {
  const tag = partial.tag.trim() || `${partial.protocol.toUpperCase()} ${partial.host}:${partial.port}`
  const claimed = extractClaimedCountry(tag)
  const cipher = (partial.cipher || '').toLowerCase()
  const security = (partial.security || 'none').toLowerCase()
  const weakCipher = cipher ? WEAK_CIPHERS.has(cipher) : false
  return {
    id: `n-${partial.index}-${Math.random().toString(36).slice(2, 7)}`,
    index: partial.index,
    tag,
    protocol: partial.protocol.toLowerCase(),
    host: partial.host.trim().replace(/^\[|\]$/g, ''),
    port: partial.port,
    security,
    transport: (partial.transport || 'tcp').toLowerCase(),
    sni: partial.sni || '',
    flow: partial.flow || '',
    cipher: cipher || '',
    insecure: Boolean(partial.insecure),
    weakCipher,
    claimedCountry: claimed.code,
    claimedSource: claimed.source,
    resolvedIp: '',
    allIps: [],
    cnameChain: [],
    dnsFailed: false,
    geo: null,
    matchStatus: 'unknown',
    suspiciousRedirect: false,
    redirectLabel: '',
    duplicateIpCount: 1,
    uri: partial.uri || '',
    raw: partial.raw
  }
}

function formatHostForUri(host: string): string {
  return host.includes(':') && !host.startsWith('[') ? `[${host}]` : host
}

function splitHostPort(hp: string): { host: string; port: number } {
  const trimmed = hp.trim()
  if (trimmed.startsWith('[')) {
    const end = trimmed.indexOf(']')
    if (end > 0) {
      const host = trimmed.slice(1, end)
      const port = asNum(trimmed.slice(end + 2), 443)
      return { host, port }
    }
  }
  const idx = trimmed.lastIndexOf(':')
  if (idx > 0) {
    return { host: trimmed.slice(0, idx), port: asNum(trimmed.slice(idx + 1), 443) }
  }
  return { host: trimmed, port: 443 }
}

function safeDecodeComponent(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

function parseWireGuardIni(iniText: string, labelHint = ''): ParsedConfig | null {
  const lines = iniText.split(/\r?\n/)
  let section: 'interface' | 'peer' | 'none' = 'none'
  const iface: Record<string, string> = {}
  const peers: Array<Record<string, string>> = []
  let currentPeer: Record<string, string> | null = null
  let commentTag = labelHint

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue
    if (line.startsWith('#') || line.startsWith(';')) {
      if (!commentTag) {
        const text = line.replace(/^[#;]+\s*/, '').trim()
        if (text && text.length <= 64) commentTag = text
      }
      continue
    }
    if (/^\[interface\]$/i.test(line)) {
      section = 'interface'
      continue
    }
    if (/^\[peer\]$/i.test(line)) {
      section = 'peer'
      currentPeer = {}
      peers.push(currentPeer)
      continue
    }
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    const val = line.slice(eq + 1).trim()
    if (section === 'interface') {
      iface[key] = val
    } else if (section === 'peer' && currentPeer) {
      currentPeer[key] = val
    }
  }

  if (!peers.length) return null

  const wgParams: Record<string, string> = {}
  let isAwg = false
  for (const [k, v] of Object.entries(iface)) {
    const lk = k.toLowerCase()
    if (AWG_KEYS.has(lk)) {
      isAwg = true
      wgParams[k] = v
    } else if (['address', 'dns', 'mtu', 'table'].includes(lk)) {
      wgParams[k] = v
    }
  }

  const format: ConfigFormat = isAwg ? 'amneziawg' : 'wireguard'
  const anatomy = makeEmptyAnatomy(format)
  anatomy.wgParams = wgParams

  const dnsKey = Object.keys(iface).find((k) => k.toLowerCase() === 'dns')
  if (dnsKey && iface[dnsKey]) {
    anatomy.hasDns = true
    anatomy.dnsServers = iface[dnsKey].split(',').map((s) => s.trim()).filter(Boolean)
  }

  const servers: ServerNode[] = []
  peers.forEach((peer, idx) => {
    const epKey = Object.keys(peer).find((k) => k.toLowerCase() === 'endpoint')
    const endpoint = epKey ? peer[epKey] : ''
    if (!endpoint) return
    const { host, port } = splitHostPort(endpoint)
    if (!host) return
    const pkKey = Object.keys(peer).find((k) => k.toLowerCase() === 'publickey')
    const pskKey = Object.keys(peer).find((k) => k.toLowerCase() === 'presharedkey')
    const allowedKey = Object.keys(peer).find((k) => k.toLowerCase() === 'allowedips')
    const privKey = Object.keys(iface).find((k) => k.toLowerCase() === 'privatekey')
    const addrKey = Object.keys(iface).find((k) => k.toLowerCase() === 'address')
    const mtuKey = Object.keys(iface).find((k) => k.toLowerCase() === 'mtu')
    const tag = commentTag || `${isAwg ? 'AmneziaWG' : 'WireGuard'} ${host}:${port}`

    const q = new URLSearchParams()
    if (pkKey && peer[pkKey]) q.set('publickey', peer[pkKey])
    if (pskKey && peer[pskKey]) q.set('presharedkey', peer[pskKey])
    if (addrKey && iface[addrKey]) q.set('address', iface[addrKey])
    if (mtuKey && iface[mtuKey]) q.set('mtu', iface[mtuKey])
    if (dnsKey && iface[dnsKey]) q.set('dns', iface[dnsKey])
    if (allowedKey && peer[allowedKey]) q.set('allowedips', peer[allowedKey])
    for (const [k, v] of Object.entries(iface)) {
      if (AWG_KEYS.has(k.toLowerCase())) q.set(k.toLowerCase(), v)
    }

    const scheme = isAwg ? 'awg' : 'wireguard'
    const priv = privKey ? encodeURIComponent(iface[privKey]) : ''
    const uri = `${scheme}://${priv}@${formatHostForUri(host)}:${port}?${q.toString()}#${encodeURIComponent(tag)}`

    const node = createNode({
      index: idx,
      tag,
      protocol: format,
      host,
      port,
      security: 'noise',
      transport: 'udp',
      cipher: 'chacha20-poly1305',
      uri,
      raw: {
        interface: iface,
        peer,
        isAmneziaWG: isAwg
      }
    })
    servers.push(node)
    anatomy.tlsCount++
  })

  if (!servers.length) return null

  return {
    format,
    servers,
    balancers: [],
    anatomy,
    rawNormalized: {
      format,
      serverCount: servers.length,
      interface: iface,
      peers
    },
    decodedText: iniText
  }
}

function parseAmneziaContainerJson(doc: Record<string, unknown>, rawText: string): ParsedConfig | null {
  const containers = Array.isArray(doc.containers) ? doc.containers : []
  const description = asStr(doc.description || doc.name || '')
  const fallbackHost = asStr(doc.hostName || doc.host || '')

  for (const c of containers) {
    const cObj = asObj(c)
    if (!cObj) continue
    for (const key of ['awg', 'wireguard']) {
      const sub = asObj(cObj[key])
      if (!sub) continue
      const lastConfigRaw = asStr(sub.last_config || '')
      if (lastConfigRaw) {
        try {
          const lc = JSON.parse(lastConfigRaw) as Record<string, unknown>
          if (typeof lc.config === 'string' && looksLikeWireGuardIni(lc.config)) {
            const parsed = parseWireGuardIni(lc.config, description || `${key.toUpperCase()} ${fallbackHost}`)
            if (parsed) {
              parsed.rawNormalized = doc
              parsed.decodedText = rawText
              return parsed
            }
          }
          const host = asStr(lc.hostName || fallbackHost)
          const port = asNum(lc.port || sub.port, 51820)
          if (host) {
            const isAwg = key === 'awg'
            const fmt: ConfigFormat = isAwg ? 'amneziawg' : 'wireguard'
            const anatomy = makeEmptyAnatomy(fmt)
            const wgParams: Record<string, string> = {}
            for (const pk of ['Jc', 'Jmin', 'Jmax', 'S1', 'S2', 'H1', 'H2', 'H3', 'H4', 'mtu']) {
              if (lc[pk] !== undefined) wgParams[pk] = String(lc[pk])
              else if (sub[pk] !== undefined) wgParams[pk] = String(sub[pk])
            }
            anatomy.wgParams = wgParams
            const node = createNode({
              index: 0,
              tag: description || `${isAwg ? 'AmneziaWG' : 'WireGuard'} ${host}:${port}`,
              protocol: fmt,
              host,
              port,
              security: 'noise',
              transport: 'udp',
              cipher: 'chacha20-poly1305',
              uri: rawText.startsWith('vpn://') || rawText.startsWith('ag://') ? rawText : '',
              raw: { ...lc, hostName: host, port }
            })
            anatomy.tlsCount++
            return {
              format: fmt,
              servers: [node],
              balancers: [],
              anatomy,
              rawNormalized: doc,
              decodedText: rawText
            }
          }
        } catch {
        }
      }
    }
    const xraySub = asObj(cObj.xray)
    if (xraySub && typeof xraySub.last_config === 'string') {
      try {
        const inner = JSON.parse(xraySub.last_config) as Record<string, unknown>
        if (Array.isArray(inner.outbounds)) {
          const parsed = parseSubscriptionPayloadSync(JSON.stringify(inner))
          parsed.rawNormalized = doc
          return parsed
        }
      } catch {
      }
    }
  }
  return null
}

function buildXrayOutboundUri(node: ServerNode): string {
  const raw = node.raw
  const protocol = node.protocol
  const settings = asObj(raw.settings) || {}
  const stream = asObj(raw.streamSettings) || {}
  const network = asStr(stream.network, node.transport || 'tcp')
  const security = asStr(stream.security, node.security || 'none')
  const tlsSettings = asObj(stream.tlsSettings) || {}
  const realitySettings = asObj(stream.realitySettings) || {}
  const wsSettings = asObj(stream.wsSettings) || {}
  const grpcSettings = asObj(stream.grpcSettings) || {}
  const xhttpSettings = asObj(stream.xhttpSettings) || asObj(stream.splithttpSettings) || {}
  const tcpSettings = asObj(stream.tcpSettings) || {}
  const hash = encodeURIComponent(node.tag)
  const hostUri = formatHostForUri(node.host)

  const appendStreamParams = (q: URLSearchParams) => {
    q.set('type', network)
    if (security === 'reality') {
      q.set('security', 'reality')
      if (realitySettings.serverName) q.set('sni', asStr(realitySettings.serverName))
      if (realitySettings.fingerprint) q.set('fp', asStr(realitySettings.fingerprint))
      if (realitySettings.publicKey) q.set('pbk', asStr(realitySettings.publicKey))
      if (realitySettings.shortId) q.set('sid', asStr(realitySettings.shortId))
      if (realitySettings.spiderX) q.set('spx', asStr(realitySettings.spiderX))
    } else if (security === 'tls') {
      q.set('security', 'tls')
      if (tlsSettings.serverName) q.set('sni', asStr(tlsSettings.serverName))
      if (tlsSettings.fingerprint) q.set('fp', asStr(tlsSettings.fingerprint))
      if (Array.isArray(tlsSettings.alpn) && tlsSettings.alpn.length) {
        q.set('alpn', tlsSettings.alpn.map(String).join(','))
      }
      if (asBool(tlsSettings.allowInsecure)) q.set('allowInsecure', '1')
    } else {
      q.set('security', 'none')
    }
    if (network === 'ws') {
      if (wsSettings.path) q.set('path', asStr(wsSettings.path))
      const wsHeaders = asObj(wsSettings.headers)
      if (wsHeaders?.Host) q.set('host', asStr(wsHeaders.Host))
      else if (wsSettings.host) q.set('host', asStr(wsSettings.host))
    } else if (network === 'grpc') {
      if (grpcSettings.serviceName) q.set('serviceName', asStr(grpcSettings.serviceName))
      if (grpcSettings.multiMode) q.set('mode', 'multi')
    } else if (network === 'xhttp' || network === 'splithttp') {
      if (xhttpSettings.path) q.set('path', asStr(xhttpSettings.path))
      if (xhttpSettings.host) q.set('host', asStr(xhttpSettings.host))
      if (xhttpSettings.mode) q.set('mode', asStr(xhttpSettings.mode))
    } else if (network === 'tcp') {
      const hdr = asObj(tcpSettings.header)
      if (hdr?.type && hdr.type !== 'none') q.set('headerType', asStr(hdr.type))
    }
  }

  if (protocol === 'vless') {
    const vnext = Array.isArray(settings.vnext) ? asObj(settings.vnext[0]) : null
    const user = vnext && Array.isArray(vnext.users) ? asObj(vnext.users[0]) : null
    const uuid = asStr(user?.id)
    if (!uuid) return ''
    const q = new URLSearchParams()
    q.set('encryption', asStr(user?.encryption, 'none'))
    if (user?.flow) q.set('flow', asStr(user.flow))
    appendStreamParams(q)
    return `vless://${uuid}@${hostUri}:${node.port}?${q.toString()}#${hash}`
  }

  if (protocol === 'vmess') {
    const vnext = Array.isArray(settings.vnext) ? asObj(settings.vnext[0]) : null
    const user = vnext && Array.isArray(vnext.users) ? asObj(vnext.users[0]) : null
    const uuid = asStr(user?.id)
    if (!uuid) return ''
    const wsHeaders = asObj(wsSettings.headers)
    const obj: Record<string, string | number> = {
      v: '2',
      ps: node.tag,
      add: node.host,
      port: node.port,
      id: uuid,
      aid: asNum(user?.alterId, 0),
      scy: asStr(user?.security, 'auto'),
      net: network,
      type: 'none',
      host: asStr(wsHeaders?.Host || wsSettings.host || xhttpSettings.host || ''),
      path: asStr(wsSettings.path || grpcSettings.serviceName || xhttpSettings.path || ''),
      tls: security === 'tls' ? 'tls' : '',
      sni: asStr(tlsSettings.serverName || ''),
      fp: asStr(tlsSettings.fingerprint || '')
    }
    if (Array.isArray(tlsSettings.alpn) && tlsSettings.alpn.length) {
      obj.alpn = tlsSettings.alpn.map(String).join(',')
    }
    return `vmess://${safeBase64Encode(JSON.stringify(obj))}`
  }

  if (protocol === 'trojan') {
    const srv = Array.isArray(settings.servers) ? asObj(settings.servers[0]) : null
    const password = asStr(srv?.password)
    if (!password) return ''
    const q = new URLSearchParams()
    appendStreamParams(q)
    return `trojan://${encodeURIComponent(password)}@${hostUri}:${node.port}?${q.toString()}#${hash}`
  }

  if (protocol === 'shadowsocks' || protocol === 'ss') {
    const srv = Array.isArray(settings.servers) ? asObj(settings.servers[0]) : null
    const method = asStr(srv?.method || settings.method)
    const password = asStr(srv?.password || settings.password)
    if (!method || !password) return ''
    const cred = safeBase64Encode(`${method}:${password}`).replace(/=+$/, '')
    return `ss://${cred}@${hostUri}:${node.port}#${hash}`
  }

  if (protocol === 'hysteria2' || protocol === 'hy2') {
    const auth = asStr(settings.password || settings.auth || '')
    const q = new URLSearchParams()
    if (node.sni) q.set('sni', node.sni)
    if (node.insecure) q.set('insecure', '1')
    return `hysteria2://${encodeURIComponent(auth)}@${hostUri}:${node.port}?${q.toString()}#${hash}`
  }

  if (protocol === 'wireguard') {
    const peers = Array.isArray(settings.peers) ? asObj(settings.peers[0]) : null
    const q = new URLSearchParams()
    if (peers?.publicKey) q.set('publickey', asStr(peers.publicKey))
    if (Array.isArray(settings.address) && settings.address[0]) q.set('address', asStr(settings.address[0]))
    return `wireguard://${encodeURIComponent(asStr(settings.secretKey || ''))}@${hostUri}:${node.port}?${q.toString()}#${hash}`
  }

  if (protocol === 'socks' || protocol === 'http') {
    const srv = Array.isArray(settings.servers) ? asObj(settings.servers[0]) : null
    const user = srv && Array.isArray(srv.users) ? asObj(srv.users[0]) : null
    const auth = user?.user ? `${encodeURIComponent(asStr(user.user))}:${encodeURIComponent(asStr(user.pass))}@` : ''
    return `${protocol}://${auth}${hostUri}:${node.port}#${hash}`
  }

  return ''
}

function buildMihomoProxyUri(node: ServerNode): string {
  const p = node.raw
  const type = node.protocol
  const hash = encodeURIComponent(node.tag)
  const hostUri = formatHostForUri(node.host)
  const reality = asObj(p['reality-opts'])
  const ws = asObj(p['ws-opts'])
  const grpc = asObj(p['grpc-opts'])
  const h2 = asObj(p['h2-opts'])

  const addMihomoCommon = (q: URLSearchParams) => {
    const net = asStr(p.network, 'tcp')
    q.set('type', net)
    if (reality) {
      q.set('security', 'reality')
      if (p.servername || p.sni) q.set('sni', asStr(p.servername || p.sni))
      if (p['client-fingerprint']) q.set('fp', asStr(p['client-fingerprint']))
      if (reality['public-key']) q.set('pbk', asStr(reality['public-key']))
      if (reality['short-id']) q.set('sid', asStr(reality['short-id']))
    } else if (asBool(p.tls)) {
      q.set('security', 'tls')
      if (p.servername || p.sni) q.set('sni', asStr(p.servername || p.sni))
      if (p['client-fingerprint']) q.set('fp', asStr(p['client-fingerprint']))
      if (Array.isArray(p.alpn) && p.alpn.length) q.set('alpn', p.alpn.map(String).join(','))
      if (asBool(p['skip-cert-verify'])) q.set('allowInsecure', '1')
    } else {
      q.set('security', 'none')
    }
    if (net === 'ws' && ws) {
      if (ws.path) q.set('path', asStr(ws.path))
      const hdrs = asObj(ws.headers)
      if (hdrs?.Host) q.set('host', asStr(hdrs.Host))
    } else if (net === 'grpc' && grpc) {
      if (grpc['grpc-service-name']) q.set('serviceName', asStr(grpc['grpc-service-name']))
    } else if (net === 'h2' && h2) {
      if (h2.path) q.set('path', asStr(h2.path))
      if (Array.isArray(h2.host) && h2.host[0]) q.set('host', asStr(h2.host[0]))
    }
  }

  if (type === 'vless' && p.uuid) {
    const q = new URLSearchParams()
    q.set('encryption', 'none')
    if (p.flow) q.set('flow', asStr(p.flow))
    addMihomoCommon(q)
    return `vless://${asStr(p.uuid)}@${hostUri}:${node.port}?${q.toString()}#${hash}`
  }

  if (type === 'vmess' && p.uuid) {
    const hdrs = asObj(ws?.headers)
    const obj: Record<string, string | number> = {
      v: '2',
      ps: node.tag,
      add: node.host,
      port: node.port,
      id: asStr(p.uuid),
      aid: asNum(p.alterId, 0),
      scy: asStr(p.cipher, 'auto'),
      net: asStr(p.network, 'tcp'),
      type: 'none',
      host: asStr(hdrs?.Host || ''),
      path: asStr(ws?.path || grpc?.['grpc-service-name'] || ''),
      tls: asBool(p.tls) ? 'tls' : '',
      sni: asStr(p.servername || p.sni || ''),
      fp: asStr(p['client-fingerprint'] || '')
    }
    return `vmess://${safeBase64Encode(JSON.stringify(obj))}`
  }

  if (type === 'trojan' && p.password) {
    const q = new URLSearchParams()
    addMihomoCommon(q)
    return `trojan://${encodeURIComponent(asStr(p.password))}@${hostUri}:${node.port}?${q.toString()}#${hash}`
  }

  if (type === 'ss' && p.cipher && p.password) {
    const cred = safeBase64Encode(`${asStr(p.cipher)}:${asStr(p.password)}`).replace(/=+$/, '')
    return `ss://${cred}@${hostUri}:${node.port}#${hash}`
  }

  if (type === 'hysteria2' || type === 'hy2') {
    const q = new URLSearchParams()
    if (p.sni) q.set('sni', asStr(p.sni))
    if (asBool(p['skip-cert-verify'])) q.set('insecure', '1')
    if (p.obfs) q.set('obfs', asStr(p.obfs))
    if (p['obfs-password']) q.set('obfs-password', asStr(p['obfs-password']))
    return `hysteria2://${encodeURIComponent(asStr(p.password || ''))}@${hostUri}:${node.port}?${q.toString()}#${hash}`
  }

  if (type === 'tuic' && p.uuid) {
    const q = new URLSearchParams()
    if (p.sni) q.set('sni', asStr(p.sni))
    if (asBool(p['skip-cert-verify'])) q.set('allow_insecure', '1')
    if (p['congestion-controller']) q.set('congestion_control', asStr(p['congestion-controller']))
    if (Array.isArray(p.alpn) && p.alpn.length) q.set('alpn', p.alpn.map(String).join(','))
    return `tuic://${asStr(p.uuid)}:${encodeURIComponent(asStr(p.password || ''))}@${hostUri}:${node.port}?${q.toString()}#${hash}`
  }

  if (type === 'socks5' || type === 'http') {
    const scheme = type === 'socks5' ? 'socks5' : 'http'
    const auth = p.username ? `${encodeURIComponent(asStr(p.username))}:${encodeURIComponent(asStr(p.password || ''))}@` : ''
    return `${scheme}://${auth}${hostUri}:${node.port}#${hash}`
  }

  if (type === 'wireguard') {
    const q = new URLSearchParams()
    if (p['public-key']) q.set('publickey', asStr(p['public-key']))
    if (p.ip) q.set('address', asStr(p.ip))
    return `wireguard://${encodeURIComponent(asStr(p['private-key'] || ''))}@${hostUri}:${node.port}?${q.toString()}#${hash}`
  }

  return ''
}

function parseXrayObject(config: Record<string, unknown>, startIdx: number, servers: ServerNode[], balancers: BalancerGroup[], anatomy: ConfigAnatomy) {
  const outbounds = Array.isArray(config.outbounds) ? config.outbounds : []
  const localNodes: ServerNode[] = []
  const tagToId = new Map<string, string>()

  for (const rawOb of outbounds) {
    const ob = asObj(rawOb)
    if (!ob) continue
    const rawProto = asStr(ob.protocol).toLowerCase()
    const protocol = rawProto === 'ss' ? 'shadowsocks' : rawProto
    const tag = asStr(ob.tag)
    if (!protocol) continue
    if (IGNORED_XRAY_PROTOCOLS.has(protocol)) {
      if (tag && !anatomy.outboundsIgnored.includes(`${tag} (${protocol})`)) {
        anatomy.outboundsIgnored.push(`${tag} (${protocol})`)
      }
      continue
    }

    const settings = asObj(ob.settings) || {}
    const stream = asObj(ob.streamSettings) || {}
    const vnext = Array.isArray(settings.vnext) ? asObj(settings.vnext[0]) : null
    const srv = Array.isArray(settings.servers) ? asObj(settings.servers[0]) : null
    const peers = Array.isArray(settings.peers) ? asObj(settings.peers[0]) : null

    let host = ''
    let port = 0
    let flow = ''
    let cipher = ''

    if (vnext) {
      host = asStr(vnext.address)
      port = asNum(vnext.port)
      const u = Array.isArray(vnext.users) ? asObj(vnext.users[0]) : null
      if (u) {
        flow = asStr(u.flow)
        cipher = asStr(u.security || u.encryption)
      }
    } else if (srv) {
      host = asStr(srv.address)
      port = asNum(srv.port)
      cipher = asStr(srv.method)
    } else if (settings.address) {
      host = asStr(settings.address)
      port = asNum(settings.port)
      cipher = asStr(settings.method)
    } else if (peers && peers.endpoint) {
      const hp = splitHostPort(asStr(peers.endpoint))
      host = hp.host
      port = hp.port
    }

    if (!host) continue

    const security = protocol === 'wireguard' ? 'noise' : asStr(stream.security, 'none').toLowerCase()
    const transport = protocol === 'wireguard' ? 'udp' : asStr(stream.network, 'tcp').toLowerCase()
    const tlsSettings = asObj(stream.tlsSettings) || {}
    const realitySettings = asObj(stream.realitySettings) || {}
    const sni = asStr(realitySettings.serverName || tlsSettings.serverName || '')
    const insecure = asBool(tlsSettings.allowInsecure)

    const remark = asStr(config.remarks || tag)
    const node = createNode({
      index: startIdx + servers.length,
      tag: tag || remark,
      protocol,
      host,
      port,
      security,
      transport,
      sni,
      flow,
      cipher,
      insecure,
      raw: ob
    })
    node.uri = buildXrayOutboundUri(node)
    servers.push(node)
    localNodes.push(node)
    if (tag) tagToId.set(tag, node.id)

    if (security === 'reality') anatomy.realityCount++
    else if (security === 'tls' || security === 'noise') anatomy.tlsCount++
    else anatomy.noneSecurityCount++
    if (insecure) anatomy.insecureCount++
    if (node.weakCipher) anatomy.weakCipherCount++
  }

  const dns = asObj(config.dns)
  if (dns && Array.isArray(dns.servers)) {
    anatomy.hasDns = true
    for (const s of dns.servers) {
      const label = typeof s === 'string' ? s : asStr(asObj(s)?.address)
      if (label && !anatomy.dnsServers.includes(label)) anatomy.dnsServers.push(label)
    }
  }

  if (config.fakedns) anatomy.hasFakeDns = true
  if (config.observatory || config.burstObservatory) anatomy.hasObservatory = true

  const inbounds = Array.isArray(config.inbounds) ? config.inbounds : []
  for (const rawIn of inbounds) {
    const inb = asObj(rawIn)
    if (!inb) continue
    const label = `${asStr(inb.tag || inb.protocol)}${inb.port ? `:${inb.port}` : ''}`
    if (label && !anatomy.inbounds.includes(label)) anatomy.inbounds.push(label)
    const proto = asStr(inb.protocol).toLowerCase()
    if (proto === 'tun') anatomy.hasTun = true
    const sniff = asObj(inb.sniffing)
    if (sniff && asBool(sniff.enabled)) anatomy.hasSniffer = true
  }

  const routing = asObj(config.routing)
  if (routing) {
    const rules = Array.isArray(routing.rules) ? routing.rules : []
    const seenBalancerTags = new Set<string>()
    anatomy.routingRuleCount += rules.length
    for (const rawRule of rules) {
      const r = asObj(rawRule)
      if (!r) continue
      const balTag = asStr(r.balancerTag)
      if (balTag) seenBalancerTags.add(balTag)
      const out = asStr(r.outboundTag || balTag).toLowerCase()
      if (out.includes('direct') || out.includes('freedom')) anatomy.directRuleCount++
      else if (out.includes('block') || out.includes('reject') || out.includes('blackhole')) anatomy.blockRuleCount++
      else anatomy.proxyRuleCount++

      const domains = Array.isArray(r.domain) ? r.domain.map(String) : []
      const ips = Array.isArray(r.ip) ? r.ip.map(String) : []
      const joined = [...domains, ...ips].join(',').toLowerCase()
      if (joined.includes('geoip:') || joined.includes('geosite:')) anatomy.hasGeoRules = true
      if (joined.includes('geoip:private') || joined.includes('192.168.') || joined.includes('127.0.0.')) anatomy.hasPrivateBypass = true

      if (anatomy.sampleRules.length < 18) {
        const matchPart = [...domains, ...ips].slice(0, 2).join(', ') || asStr(r.network || r.protocol || '*')
        anatomy.sampleRules.push(`${matchPart} → ${asStr(r.outboundTag || balTag || 'proxy')}`)
      }
    }

    const rBalancers = Array.isArray(routing.balancers) ? routing.balancers : []
    const declaredTags = new Set<string>()
    const scopePool = localNodes.length > 0 ? localNodes : servers
    const matchSelector = (nodeTag: string, selector: string[], allowSubstring = false): boolean => {
      const lowTag = nodeTag.toLowerCase()
      for (const rawSel of selector) {
        const sel = rawSel.trim()
        if (!sel || sel === '*') return true
        const lowSel = sel.toLowerCase()
        if (nodeTag === sel || nodeTag.startsWith(sel) || lowTag.startsWith(lowSel)) {
          return true
        }
        if (allowSubstring && lowSel.length >= 4 && lowTag.includes(lowSel)) {
          return true
        }
      }
      return false
    }

    for (const rawBal of rBalancers) {
      const bal = asObj(rawBal)
      if (!bal) continue
      anatomy.hasBalancers = true
      const tag = asStr(bal.tag || `balancer-${balancers.length + 1}`)
      declaredTags.add(tag)
      const selector = Array.isArray(bal.selector) ? bal.selector.map(String) : []
      const fallbackTag = asStr(bal.fallbackTag)
      const strategyObj = asObj(bal.strategy)
      const strategy = asStr(strategyObj?.type, 'random')
      const matchedIds: string[] = []
      if (selector.length === 0) {
        for (const s of scopePool) matchedIds.push(s.id)
      } else {
        for (const s of scopePool) {
          if (matchSelector(s.tag, selector, false)) matchedIds.push(s.id)
        }
        if (!matchedIds.length) {
          for (const s of scopePool) {
            if (matchSelector(s.tag, selector, true)) matchedIds.push(s.id)
          }
        }
        if (!matchedIds.length) {
          for (const s of servers) {
            if (matchSelector(s.tag, selector, false)) matchedIds.push(s.id)
          }
        }
      }
      if (fallbackTag && tagToId.has(fallbackTag)) {
        matchedIds.push(tagToId.get(fallbackTag)!)
      }
      if (!matchedIds.length && selector.length > 0) {
        for (const [t, id] of tagToId.entries()) {
          if (matchSelector(t, selector)) matchedIds.push(id)
        }
      }
      const uniqueMembers = Array.from(new Set(matchedIds))
      const displayLabel = config.remarks && asStr(config.remarks) !== tag
        ? `${asStr(config.remarks)} · ${tag}`
        : tag
      balancers.push({
        id: `b-xray-${balancers.length}`,
        tag: displayLabel,
        type: 'balancer',
        strategy,
        selector: selector.length ? selector : ['*'],
        memberIds: uniqueMembers,
        source: 'xray'
      })
    }

    for (const orphanTag of seenBalancerTags) {
      if (declaredTags.has(orphanTag) || !scopePool.length) continue
      anatomy.hasBalancers = true
      balancers.push({
        id: `b-xray-${balancers.length}`,
        tag: orphanTag,
        type: 'balancer',
        strategy: 'auto',
        selector: [orphanTag],
        memberIds: scopePool.map((s) => s.id),
        source: 'xray'
      })
    }
  }
}

function parseMihomoObject(doc: Record<string, unknown>): ParsedConfig {
  const anatomy = makeEmptyAnatomy('mihomo')
  const servers: ServerNode[] = []
  const balancers: BalancerGroup[] = []
  const nameToId = new Map<string, string>()

  const proxies = Array.isArray(doc.proxies) ? doc.proxies : []
  for (const rawP of proxies) {
    const p = asObj(rawP)
    if (!p) continue
    const type = asStr(p.type).toLowerCase()
    const name = asStr(p.name)
    if (!type || IGNORED_MIHOMO_TYPES.has(type)) {
      if (name) anatomy.outboundsIgnored.push(`${name} (${type})`)
      continue
    }
    const host = asStr(p.server)
    const port = asNum(p.port)
    if (!host) continue

    const reality = asObj(p['reality-opts'])
    const security = reality
      ? 'reality'
      : type === 'wireguard'
        ? 'noise'
        : asBool(p.tls) || type === 'trojan' || type === 'hysteria2' || type === 'hy2' || type === 'tuic'
          ? 'tls'
          : 'none'
    const transport = asStr(p.network, type === 'hysteria2' || type === 'hy2' || type === 'tuic' || type === 'wireguard' ? 'udp' : 'tcp')
    const sni = asStr(p.servername || p.sni || '')
    const flow = asStr(p.flow || '')
    const cipher = asStr(p.cipher || '')
    const insecure = asBool(p['skip-cert-verify'])

    const node = createNode({
      index: servers.length,
      tag: name,
      protocol: type,
      host,
      port,
      security,
      transport,
      sni,
      flow,
      cipher,
      insecure,
      raw: p
    })
    node.uri = buildMihomoProxyUri(node)
    servers.push(node)
    nameToId.set(node.tag, node.id)

    if (security === 'reality') anatomy.realityCount++
    else if (security === 'tls' || security === 'noise') anatomy.tlsCount++
    else anatomy.noneSecurityCount++
    if (insecure) anatomy.insecureCount++
    if (node.weakCipher) anatomy.weakCipherCount++
  }

  const groups = Array.isArray(doc['proxy-groups']) ? doc['proxy-groups'] : []
  for (const rawG of groups) {
    const g = asObj(rawG)
    if (!g) continue
    anatomy.hasBalancers = true
    const tag = asStr(g.name || `group-${balancers.length + 1}`)
    const type = asStr(g.type, 'select')
    const strategy = asStr(g.strategy || g.type, type)
    const membersRaw = Array.isArray(g.proxies) ? g.proxies.map(String) : []
    const memberIds: string[] = []
    for (const m of membersRaw) {
      const id = nameToId.get(m)
      if (id) memberIds.push(id)
    }
    if (memberIds.length === 0 && g.filter) {
      try {
        const rx = new RegExp(asStr(g.filter), 'i')
        for (const s of servers) {
          if (rx.test(s.tag)) memberIds.push(s.id)
        }
      } catch {
      }
    }
    balancers.push({
      id: `b-mihomo-${balancers.length}`,
      tag,
      type,
      strategy,
      selector: membersRaw.slice(0, 8),
      memberIds: Array.from(new Set(memberIds)),
      source: 'mihomo'
    })
  }

  const dns = asObj(doc.dns)
  if (dns && asBool(dns.enable ?? true)) {
    anatomy.hasDns = true
    const ns = Array.isArray(dns.nameserver) ? dns.nameserver : []
    const fb = Array.isArray(dns.fallback) ? dns.fallback : []
    const def = Array.isArray(dns['default-nameserver']) ? dns['default-nameserver'] : []
    for (const s of [...def, ...ns, ...fb]) {
      const label = asStr(s)
      if (label && !anatomy.dnsServers.includes(label)) anatomy.dnsServers.push(label)
    }
    if (asStr(dns['enhanced-mode']).toLowerCase() === 'fake-ip') {
      anatomy.hasFakeDns = true
    }
  }

  const tun = asObj(doc.tun)
  if (tun && asBool(tun.enable)) anatomy.hasTun = true
  const sniffer = asObj(doc.sniffer)
  if (sniffer && asBool(sniffer.enable)) anatomy.hasSniffer = true

  if (doc['mixed-port']) anatomy.inbounds.push(`mixed:${doc['mixed-port']}`)
  if (doc.port) anatomy.inbounds.push(`http:${doc.port}`)
  if (doc['socks-port']) anatomy.inbounds.push(`socks:${doc['socks-port']}`)
  if (doc['redir-port']) anatomy.inbounds.push(`redir:${doc['redir-port']}`)
  if (doc['tproxy-port']) anatomy.inbounds.push(`tproxy:${doc['tproxy-port']}`)

  const rules = Array.isArray(doc.rules) ? doc.rules : []
  anatomy.routingRuleCount = rules.length
  for (const rawR of rules) {
    const line = asStr(rawR)
    const upper = line.toUpperCase()
    if (upper.includes(',DIRECT')) anatomy.directRuleCount++
    else if (upper.includes(',REJECT')) anatomy.blockRuleCount++
    else anatomy.proxyRuleCount++
    if (upper.startsWith('GEOIP,') || upper.startsWith('GEOSITE,') || upper.includes('GEOIP') || upper.includes('GEOSITE')) {
      anatomy.hasGeoRules = true
    }
    if (upper.includes('LAN') || upper.includes('192.168.') || upper.includes('127.0.0.')) {
      anatomy.hasPrivateBypass = true
    }
    if (anatomy.sampleRules.length < 18 && line) anatomy.sampleRules.push(line)
  }

  const rp = asObj(doc['rule-providers'])
  if (rp) anatomy.ruleProviders = Object.keys(rp)
  const pp = asObj(doc['proxy-providers'])
  if (pp) anatomy.proxyProviders = Object.keys(pp)

  return {
    format: 'mihomo',
    servers,
    balancers,
    anatomy,
    rawNormalized: doc,
    decodedText: ''
  }
}

function parseSingleUri(rawUri: string, index: number): { node: ServerNode; wgParams?: Record<string, string> } | null {
  const uri = rawUri.trim()
  if (!uri) return null

  const schemeMatch = uri.match(/^([a-z0-9+.-]+):\/\//i)
  if (!schemeMatch) return null
  const scheme = schemeMatch[1].toLowerCase()

  try {
    if (scheme === 'vmess') {
      const hashIdx = uri.indexOf('#')
      const body = hashIdx >= 0 ? uri.slice(8, hashIdx) : uri.slice(8)
      const decoded = safeBase64Decode(body)
      if (!decoded) return null
      const obj = JSON.parse(decoded) as Record<string, unknown>
      const host = asStr(obj.add)
      const port = asNum(obj.port)
      if (!host) return null
      const tls = asStr(obj.tls).toLowerCase()
      return {
        node: createNode({
          index,
          tag: asStr(obj.ps || `VMess ${host}`),
          protocol: 'vmess',
          host,
          port,
          security: tls === 'tls' ? 'tls' : 'none',
          transport: asStr(obj.net, 'tcp'),
          sni: asStr(obj.sni || obj.host || ''),
          cipher: asStr(obj.scy, 'auto'),
          insecure: asBool(obj.allowInsecure),
          uri,
          raw: obj
        })
      }
    }

    if (scheme === 'ss') {
      const hashIdx = uri.indexOf('#')
      const tag = hashIdx >= 0 ? safeDecodeComponent(uri.slice(hashIdx + 1)) : ''
      const withoutHash = hashIdx >= 0 ? uri.slice(5, hashIdx) : uri.slice(5)
      const qIdx = withoutHash.indexOf('?')
      const mainPart = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash
      let method = ''
      let host = ''
      let port = 0
      if (mainPart.includes('@')) {
        const atIdx = mainPart.lastIndexOf('@')
        const userPart = mainPart.slice(0, atIdx)
        const hostPart = mainPart.slice(atIdx + 1)
        const dec = userPart.includes(':') ? userPart : (safeBase64Decode(userPart) || userPart)
        method = dec.split(':')[0] || ''
        const hp = splitHostPort(hostPart)
        host = hp.host
        port = hp.port
      } else {
        const dec = safeBase64Decode(mainPart)
        if (!dec) return null
        const atIdx = dec.lastIndexOf('@')
        if (atIdx < 0) return null
        method = dec.slice(0, atIdx).split(':')[0] || ''
        const hp = splitHostPort(dec.slice(atIdx + 1))
        host = hp.host
        port = hp.port
      }
      if (!host) return null
      return {
        node: createNode({
          index,
          tag: tag || `SS ${host}`,
          protocol: 'ss',
          host,
          port,
          security: 'none',
          transport: 'tcp',
          cipher: method,
          uri,
          raw: { method, server: host, port, tag }
        })
      }
    }

    if (scheme === 'ssr') {
      const decoded = safeBase64Decode(uri.slice(6))
      if (!decoded) return null
      const main = decoded.split('/?')[0]
      const parts = main.split(':')
      if (parts.length < 6) return null
      const host = parts[0]
      const port = asNum(parts[1])
      const method = parts[3]
      let tag = `SSR ${host}`
      const params = new URLSearchParams(decoded.split('/?')[1] || '')
      if (params.get('remarks')) {
        tag = safeBase64Decode(params.get('remarks')!) || tag
      }
      return {
        node: createNode({
          index,
          tag,
          protocol: 'ssr',
          host,
          port,
          security: 'none',
          transport: 'tcp',
          cipher: method,
          uri,
          raw: { host, port, method, tag }
        })
      }
    }

    if (scheme === 'ag' || scheme === 'awg' || scheme === 'amneziawg' || scheme === 'wireguard' || scheme === 'wg') {
      const hashIdx = uri.indexOf('#')
      const bodyWithoutHash = hashIdx >= 0 ? uri.slice(scheme.length + 3, hashIdx) : uri.slice(scheme.length + 3)
      const tagHint = hashIdx >= 0 ? safeDecodeComponent(uri.slice(hashIdx + 1)) : ''
      if (!bodyWithoutHash.includes('@') && !bodyWithoutHash.includes('?')) {
        const decoded = safeBase64Decode(bodyWithoutHash)
        if (decoded && looksLikeWireGuardIni(decoded)) {
          const parsedIni = parseWireGuardIni(decoded, tagHint)
          if (parsedIni && parsedIni.servers[0]) {
            return { node: { ...parsedIni.servers[0], index, uri }, wgParams: parsedIni.anatomy.wgParams }
          }
        }
      }
      const url = new URL(uri)
      const host = url.hostname.replace(/^\[|\]$/g, '')
      if (!host) return null
      const port = asNum(url.port, 51820)
      const q = url.searchParams
      const wgParams: Record<string, string> = {}
      let hasAwg = scheme === 'ag' || scheme === 'awg' || scheme === 'amneziawg'
      q.forEach((v, k) => {
        if (AWG_KEYS.has(k.toLowerCase())) {
          hasAwg = true
          wgParams[k] = v
        } else if (['address', 'dns', 'mtu'].includes(k.toLowerCase())) {
          wgParams[k] = v
        }
      })
      const proto = hasAwg ? 'amneziawg' : 'wireguard'
      const tag = tagHint || `${hasAwg ? 'AmneziaWG' : 'WireGuard'} ${host}:${port}`
      return {
        node: createNode({
          index,
          tag,
          protocol: proto,
          host,
          port,
          security: 'noise',
          transport: 'udp',
          cipher: 'chacha20-poly1305',
          uri,
          raw: { tag, protocol: proto, host, port, query: Object.fromEntries(q.entries()) }
        }),
        wgParams
      }
    }

    const url = new URL(uri)
    const host = url.hostname.replace(/^\[|\]$/g, '')
    if (!host) return null
    const port = asNum(url.port, scheme === 'http' ? 80 : 443)
    const tag = safeDecodeComponent(url.hash.slice(1)) || `${scheme.toUpperCase()} ${host}`
    const q = url.searchParams
    const proto = scheme === 'hy2' ? 'hysteria2' : scheme
    const secRaw = (q.get('security') || '').toLowerCase()
    const security = secRaw || (proto === 'trojan' || proto === 'hysteria2' || proto === 'hysteria' || proto === 'tuic' ? 'tls' : 'none')
    const transport = (q.get('type') || q.get('net') || (proto === 'hysteria2' || proto === 'tuic' ? 'udp' : 'tcp')).toLowerCase()
    const sni = q.get('sni') || q.get('peer') || ''
    const flow = q.get('flow') || ''
    const cipher = q.get('encryption') || ''
    const insecure = q.get('allowInsecure') === '1' || q.get('insecure') === '1' || q.get('allow_insecure') === '1'

    const raw: Record<string, unknown> = {
      tag,
      protocol: proto,
      host,
      port,
      security,
      transport,
      sni,
      flow,
      insecure,
      query: Object.fromEntries(q.entries())
    }

    return {
      node: createNode({
        index,
        tag,
        protocol: proto,
        host,
        port,
        security,
        transport,
        sni,
        flow,
        cipher: cipher === 'none' ? '' : cipher,
        insecure,
        uri,
        raw
      })
    }
  } catch {
    return null
  }
}

function parseSubscriptionPayloadSync(rawText: string): ParsedConfig {
  const decoded = unwrapBase64Layers(rawText).trim()
  if (!decoded) {
    throw new Error('EMPTY_CONFIG')
  }

  if (looksLikeWireGuardIni(decoded)) {
    const wg = parseWireGuardIni(decoded)
    if (wg) return wg
  }

  if (decoded.startsWith('{') || decoded.startsWith('[')) {
    try {
      const json = JSON.parse(decoded) as unknown
      const anatomy = makeEmptyAnatomy('xray')
      const servers: ServerNode[] = []
      const balancers: BalancerGroup[] = []

      if (Array.isArray(json)) {
        for (const item of json) {
          const obj = asObj(item)
          if (obj && (Array.isArray(obj.outbounds) || obj.routing)) {
            parseXrayObject(obj, 0, servers, balancers, anatomy)
          }
        }
        if (servers.length > 0) {
          return {
            format: 'xray',
            servers,
            balancers,
            anatomy,
            rawNormalized: { configs: json, serverCount: servers.length, balancers },
            decodedText: decoded
          }
        }
      } else {
        const obj = asObj(json)
        if (obj) {
          if (Array.isArray(obj.containers)) {
            const amn = parseAmneziaContainerJson(obj, decoded)
            if (amn) return amn
          }
          if (Array.isArray(obj.outbounds) || obj.routing) {
            parseXrayObject(obj, 0, servers, balancers, anatomy)
            if (servers.length > 0) {
              return {
                format: 'xray',
                servers,
                balancers,
                anatomy,
                rawNormalized: obj,
                decodedText: decoded
              }
            }
          }
          if (Array.isArray(obj.proxies) || Array.isArray(obj['proxy-groups'])) {
            const m = parseMihomoObject(obj)
            m.decodedText = decoded
            return m
          }
        }
      }
    } catch {
    }
  }

  if (/^(proxies|proxy-groups|port|mixed-port|rules|dns|tun)\s*:/m.test(decoded)) {
    try {
      const doc = yaml.load(decoded) as unknown
      const obj = asObj(doc)
      if (obj && (Array.isArray(obj.proxies) || Array.isArray(obj['proxy-groups']))) {
        const m = parseMihomoObject(obj)
        m.decodedText = decoded
        return m
      }
    } catch {
    }
  }

  const lines = decoded.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const servers: ServerNode[] = []
  const anatomy = makeEmptyAnatomy('uri-list')
  let sawAwg = false
  let sawWg = false

  for (const line of lines) {
    if (line.startsWith('#') || line.startsWith('//')) continue
    const parsed = parseSingleUri(line, servers.length)
    if (!parsed) continue
    const { node, wgParams } = parsed
    servers.push(node)
    if (node.protocol === 'amneziawg') sawAwg = true
    if (node.protocol === 'wireguard') sawWg = true
    if (wgParams && Object.keys(wgParams).length) {
      anatomy.wgParams = { ...anatomy.wgParams, ...wgParams }
      if (wgParams.dns) {
        anatomy.hasDns = true
        anatomy.dnsServers = wgParams.dns.split(',').map((s) => s.trim()).filter(Boolean)
      }
    }
    if (node.security === 'reality') anatomy.realityCount++
    else if (node.security === 'tls' || node.security === 'noise') anatomy.tlsCount++
    else anatomy.noneSecurityCount++
    if (node.insecure) anatomy.insecureCount++
    if (node.weakCipher) anatomy.weakCipherCount++
  }

  if (servers.length > 0) {
    const format: ConfigFormat = servers.every((s) => s.protocol === 'amneziawg') && sawAwg
      ? 'amneziawg'
      : servers.every((s) => s.protocol === 'wireguard') && sawWg
        ? 'wireguard'
        : 'uri-list'
    anatomy.format = format
    return {
      format,
      servers,
      balancers: [],
      anatomy,
      rawNormalized: {
        format,
        serverCount: servers.length,
        servers: servers.map((s) => ({
          tag: s.tag,
          protocol: s.protocol,
          host: s.host,
          port: s.port,
          security: s.security,
          transport: s.transport,
          sni: s.sni || undefined,
          claimedCountry: s.claimedCountry || undefined,
          uri: s.uri
        }))
      },
      decodedText: decoded
    }
  }

  throw new Error('PARSE_FAILED')
}

export async function parseSubscriptionPayload(rawText: string): Promise<ParsedConfig> {
  const trimmed = rawText.trim()
  if (/^(vpn|amnezia|amneziawg|awg|ag):\/\//i.test(trimmed) && !trimmed.includes('\n')) {
    const decodedAmn = await decodeAmneziaVpnUri(trimmed)
    if (decodedAmn) {
      const parsed = parseSubscriptionPayloadSync(decodedAmn)
      if (!parsed.decodedText) parsed.decodedText = decodedAmn
      return parsed
    }
  }
  return parseSubscriptionPayloadSync(rawText)
}
