export type Locale = 'ru' | 'en' | 'zh' | 'es'

export type OsType = 'Android' | 'iOS'

export type ConfigFormat = 'mihomo' | 'xray' | 'uri-list' | 'wireguard' | 'amneziawg' | 'mixed'

export type RatingTier = 'notRecommended' | 'unsatisfactory' | 'good' | 'excellent'

export interface HwidConfig {
  hwid: string
  os: OsType
  osVersion: string
  deviceModel: string
  userAgent: string
  uaMode: 'auto' | 'custom'
}

export interface OptionsConfig {
  disableHwid: boolean
  bypassCache: boolean
  useCorsProxy: boolean
  tls13Only: boolean
}

export interface GeoInfo {
  ip: string
  countryCode: string
  countryName: string
  city: string
  isp: string
  asn: string
  org: string
  hosting: boolean
  proxy: boolean
  anycast: boolean
  isPrivate: boolean
  source: string
  conflictCode: string
}

export interface ServerNode {
  id: string
  index: number
  tag: string
  protocol: string
  host: string
  port: number
  security: string
  transport: string
  sni: string
  flow: string
  cipher: string
  insecure: boolean
  weakCipher: boolean
  claimedCountry: string
  claimedSource: 'flag' | 'code' | 'name' | 'none'
  resolvedIp: string
  allIps: string[]
  cnameChain: string[]
  dnsFailed: boolean
  geo: GeoInfo | null
  matchStatus: 'match' | 'mismatch' | 'unknown' | 'error'
  suspiciousRedirect: boolean
  redirectLabel: string
  duplicateIpCount: number
  uri: string
  raw: Record<string, unknown>
}

export interface BalancerGroup {
  id: string
  tag: string
  type: string
  strategy: string
  selector: string[]
  memberIds: string[]
  source: 'xray' | 'mihomo'
}

export interface SubscriptionMeta {
  title: string
  upload: number
  download: number
  total: number
  expire: number
  updateInterval: string
  supportUrl: string
  webPageUrl: string
  announce: string
  sourceUrl: string
  finalUrl: string
  redirected: boolean
  httpStatus: number
}

export interface ConfigAnatomy {
  format: ConfigFormat
  hasBalancers: boolean
  hasDns: boolean
  dnsServers: string[]
  hasFakeDns: boolean
  hasSniffer: boolean
  hasTun: boolean
  inbounds: string[]
  routingRuleCount: number
  directRuleCount: number
  blockRuleCount: number
  proxyRuleCount: number
  hasGeoRules: boolean
  hasPrivateBypass: boolean
  tlsCount: number
  realityCount: number
  noneSecurityCount: number
  insecureCount: number
  weakCipherCount: number
  hasObservatory: boolean
  ruleProviders: string[]
  proxyProviders: string[]
  outboundsIgnored: string[]
  sampleRules: string[]
  wgParams: Record<string, string>
}

export interface AnalysisIssue {
  id: string
  severity: 'critical' | 'warning' | 'info' | 'good'
  code: string
  params?: Record<string, string | number>
}

export interface CountryStat {
  code: string
  count: number
  percent: number
}

export interface ProtocolStat {
  name: string
  count: number
  percent: number
}

export interface DuplicateCluster {
  ip: string
  countryCode: string
  count: number
  tags: string[]
  claimedCountries: string[]
  hasMultiCountryConflict: boolean
  hasMismatchWithReal: boolean
}

export interface AnalysisReport {
  id: string
  timestamp: number
  format: ConfigFormat
  score: number
  tier: RatingTier
  meta: SubscriptionMeta
  anatomy: ConfigAnatomy
  servers: ServerNode[]
  balancers: BalancerGroup[]
  issues: AnalysisIssue[]
  claimedCountries: CountryStat[]
  realCountries: CountryStat[]
  protocols: ProtocolStat[]
  transports: ProtocolStat[]
  duplicateClusters: DuplicateCluster[]
  totalServers: number
  matchedCount: number
  mismatchCount: number
  unknownCount: number
  errorCount: number
  redirectCount: number
  uniqueIpCount: number
  duplicateNodeCount: number
  multiCountryDupCount: number
  originalText: string
  normalizedJson: Record<string, unknown>
}

export interface ProgressState {
  phase: 'idle' | 'fetching' | 'decoding' | 'parsing' | 'resolving' | 'geo' | 'scoring' | 'done' | 'error'
  percent: number
  detail: string
  doneCount: number
  totalCount: number
}

export type AppErrorCode =
  | 'INVALID_URL'
  | 'ENCRYPTED_HAPP'
  | 'ENCRYPTED_INCY'
  | 'SUB_ERROR'
  | 'DECRYPT_FAILED'
  | 'TLS_ERROR'
  | 'CORS_BLOCKED'
  | 'HTTP_ERROR'
  | 'NETWORK_ERROR'
  | 'EMPTY_RESPONSE'
  | 'PARSE_ERROR'
