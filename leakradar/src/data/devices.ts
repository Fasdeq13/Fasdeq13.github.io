import type { HwidConfig, OsType } from '../types'

export const OS_VERSIONS: Record<OsType, string[]> = {
  Android: ['13', '14', '15', '16'],
  iOS: ['17.7', '18.4', '18.6', '26.1']
}

export const ANDROID_DEVICES: string[] = [
  'Samsung Galaxy S25 Ultra',
  'Samsung Galaxy S25+',
  'Samsung Galaxy S25',
  'Samsung Galaxy S24 Ultra',
  'Samsung Galaxy S24+',
  'Samsung Galaxy S24',
  'Samsung Galaxy S24 FE',
  'Samsung Galaxy S23 Ultra',
  'Samsung Galaxy S23+',
  'Samsung Galaxy S23',
  'Samsung Galaxy S23 FE',
  'Samsung Galaxy S22 Ultra',
  'Samsung Galaxy S22+',
  'Samsung Galaxy S22',
  'Samsung Galaxy Z Fold6',
  'Samsung Galaxy Z Fold5',
  'Samsung Galaxy Z Flip6',
  'Samsung Galaxy Z Flip5',
  'Samsung Galaxy A56 5G',
  'Samsung Galaxy A55 5G',
  'Samsung Galaxy A54 5G',
  'Samsung Galaxy A36 5G',
  'Samsung Galaxy A35 5G',
  'Samsung Galaxy A34 5G',
  'Samsung Galaxy A25 5G',
  'Samsung Galaxy A16 5G',
  'Google Pixel 10 Pro XL',
  'Google Pixel 10 Pro',
  'Google Pixel 10',
  'Google Pixel 9 Pro XL',
  'Google Pixel 9 Pro Fold',
  'Google Pixel 9 Pro',
  'Google Pixel 9',
  'Google Pixel 9a',
  'Google Pixel 8 Pro',
  'Google Pixel 8',
  'Google Pixel 8a',
  'Google Pixel 7 Pro',
  'Google Pixel 7',
  'Google Pixel 7a',
  'Xiaomi 15 Ultra',
  'Xiaomi 15 Pro',
  'Xiaomi 15',
  'Xiaomi 14 Ultra',
  'Xiaomi 14 Pro',
  'Xiaomi 14',
  'Xiaomi 14T Pro',
  'Xiaomi 14T',
  'Xiaomi 13 Ultra',
  'Xiaomi 13 Pro',
  'Xiaomi 13',
  'Xiaomi 13T Pro',
  'Redmi Note 14 Pro+ 5G',
  'Redmi Note 14 Pro 5G',
  'Redmi Note 14 5G',
  'Redmi Note 13 Pro+ 5G',
  'Redmi Note 13 Pro 5G',
  'Redmi Note 13 5G',
  'Redmi K80 Pro',
  'Redmi K70 Ultra',
  'POCO F7 Ultra',
  'POCO F7 Pro',
  'POCO F6 Pro',
  'POCO F6',
  'POCO X7 Pro',
  'POCO X6 Pro',
  'OnePlus 13',
  'OnePlus 13R',
  'OnePlus 12',
  'OnePlus 12R',
  'OnePlus 11',
  'OnePlus Open',
  'OnePlus Nord 4',
  'OnePlus Nord CE4',
  'Nothing Phone (3a) Pro',
  'Nothing Phone (3a)',
  'Nothing Phone (2a) Plus',
  'Nothing Phone (2a)',
  'Nothing Phone (2)',
  'Realme GT 7 Pro',
  'Realme GT 6',
  'Realme GT 6T',
  'Realme 13 Pro+',
  'OPPO Find X8 Pro',
  'OPPO Find X8',
  'OPPO Find X7 Ultra',
  'OPPO Reno13 Pro',
  'vivo X200 Pro',
  'vivo X200',
  'vivo X100 Ultra',
  'vivo X100 Pro',
  'iQOO 13',
  'iQOO 12',
  'Honor Magic7 Pro',
  'Honor Magic6 Pro',
  'Honor 200 Pro',
  'Asus ROG Phone 9 Pro',
  'Asus Zenfone 11 Ultra',
  'Sony Xperia 1 VI',
  'Sony Xperia 5 V',
  'Motorola Edge 50 Ultra',
  'Motorola Edge 50 Pro',
  'Motorola Razr 50 Ultra',
  'Huawei Pura 70 Ultra',
  'Huawei Mate 60 Pro'
]

export const IOS_DEVICES: string[] = [
  'iPhone 17 Pro Max',
  'iPhone 17 Pro',
  'iPhone 17 Air',
  'iPhone 17',
  'iPhone 16 Pro Max',
  'iPhone 16 Pro',
  'iPhone 16 Plus',
  'iPhone 16',
  'iPhone 16e',
  'iPhone 15 Pro Max',
  'iPhone 15 Pro',
  'iPhone 15 Plus',
  'iPhone 15',
  'iPhone 14 Pro Max',
  'iPhone 14 Pro',
  'iPhone 14 Plus',
  'iPhone 14',
  'iPhone 13 Pro Max',
  'iPhone 13 Pro',
  'iPhone 13',
  'iPhone 13 mini',
  'iPhone SE (3rd gen)',
  'iPad Pro 13 (M4)',
  'iPad Pro 11 (M4)',
  'iPad Pro 12.9 (M2)',
  'iPad Pro 11 (M2)',
  'iPad Air 13 (M3)',
  'iPad Air 11 (M3)',
  'iPad Air 13 (M2)',
  'iPad Air 11 (M2)',
  'iPad mini (A17 Pro)',
  'iPad (11th gen)',
  'iPad (10th gen)'
]

export const TOTAL_DEVICES_COUNT = ANDROID_DEVICES.length + IOS_DEVICES.length

function pick<T>(list: T[]): T {
  const buf = new Uint32Array(1)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(buf)
    return list[buf[0] % list.length]
  }
  return list[Math.floor(Math.random() * list.length)]
}

export function randomHex(length = 16): string {
  const bytes = new Uint8Array(Math.ceil(length / 2))
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, length).toUpperCase()
}

export function generateUserAgent(): string {
  const app = Math.random() < 0.5 ? 'Happ' : 'Incy'
  const major = Math.random() < 0.5 ? 3 : 4
  const minor = Math.floor(Math.random() * 10)
  const patch = Math.floor(Math.random() * 10)
  return `${app}/${major}.${minor}.${patch}`
}

export function getDevicesForOs(os: OsType): string[] {
  return os === 'iOS' ? IOS_DEVICES : ANDROID_DEVICES
}

export function generateHwidConfig(forcedOs?: OsType): HwidConfig {
  const os: OsType = forcedOs ?? (Math.random() < 0.58 ? 'Android' : 'iOS')
  const osVersion = pick(OS_VERSIONS[os])
  const deviceModel = pick(getDevicesForOs(os))
  const hwid = os === 'iOS'
    ? `${randomHex(8)}-${randomHex(4)}-${randomHex(4)}-${randomHex(4)}-${randomHex(12)}`
    : randomHex(16)
  return {
    hwid,
    os,
    osVersion,
    deviceModel,
    userAgent: generateUserAgent(),
    uaMode: 'auto'
  }
}
