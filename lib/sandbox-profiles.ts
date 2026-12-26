export type OsId =
  | 'windows-11'
  | 'windows-10'
  | 'macos-sequoia'
  | 'ubuntu-24'
  | 'android-15'
  | 'ios-18';

export type DeviceCategory = 'desktop' | 'tablet' | 'mobile';

export type Orientation = 'portrait' | 'landscape';

export interface OsProfile {
  id: OsId;
  name: string;
  shortName: string;
  family: 'windows' | 'macos' | 'linux' | 'android' | 'ios';
  platform: string;
  chPlatform: string;
  chPlatformVersion: string;
  architecture: string;
  uaOsToken: string;
  defaultCategory: DeviceCategory;
  isMobileOs: boolean;
}

export interface ChromeVersionProfile {
  major: number;
  fullVersion: string;
  releaseDate: string;
  channel: 'Stable' | 'Legacy' | 'LTS';
  engineNote: string;
}

export interface DeviceProfile {
  id: string;
  name: string;
  category: DeviceCategory;
  width: number;
  height: number;
  deviceScaleFactor: number;
  mobile: boolean;
  hasTouch: boolean;
  recommendedOs: OsId;
  uaModel?: string;
}

export interface SandboxEnvironment {
  osId: OsId;
  chromeMajor: number;
  deviceId: string;
  width: number;
  height: number;
  orientation: Orientation;
  deviceScaleFactor: number;
}

export interface EmulationPayload {
  userAgent: string;
  platform: string;
  acceptLanguage: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
  mobile: boolean;
  hasTouch: boolean;
  userAgentMetadata: {
    brands: Array<{ brand: string; version: string }>;
    fullVersionList: Array<{ brand: string; version: string }>;
    fullVersion: string;
    platform: string;
    platformVersion: string;
    architecture: string;
    model: string;
    mobile: boolean;
  };
}

export const OS_PROFILES: OsProfile[] = [
  {
    id: 'windows-11',
    name: 'Windows 11',
    shortName: 'Win 11',
    family: 'windows',
    platform: 'Win32',
    chPlatform: 'Windows',
    chPlatformVersion: '15.0.0',
    architecture: 'x86',
    uaOsToken: 'Windows NT 10.0; Win64; x64',
    defaultCategory: 'desktop',
    isMobileOs: false,
  },
  {
    id: 'windows-10',
    name: 'Windows 10',
    shortName: 'Win 10',
    family: 'windows',
    platform: 'Win32',
    chPlatform: 'Windows',
    chPlatformVersion: '10.0.0',
    architecture: 'x86',
    uaOsToken: 'Windows NT 10.0; Win64; x64',
    defaultCategory: 'desktop',
    isMobileOs: false,
  },
  {
    id: 'macos-sequoia',
    name: 'macOS 15 Sequoia',
    shortName: 'macOS 15',
    family: 'macos',
    platform: 'MacIntel',
    chPlatform: 'macOS',
    chPlatformVersion: '15.2.0',
    architecture: 'arm',
    uaOsToken: 'Macintosh; Intel Mac OS X 10_15_7',
    defaultCategory: 'desktop',
    isMobileOs: false,
  },
  {
    id: 'ubuntu-24',
    name: 'Ubuntu 24.04 Linux',
    shortName: 'Ubuntu 24',
    family: 'linux',
    platform: 'Linux x86_64',
    chPlatform: 'Linux',
    chPlatformVersion: '6.8.0',
    architecture: 'x86',
    uaOsToken: 'X11; Linux x86_64',
    defaultCategory: 'desktop',
    isMobileOs: false,
  },
  {
    id: 'android-15',
    name: 'Android 15',
    shortName: 'Android 15',
    family: 'android',
    platform: 'Linux armv81',
    chPlatform: 'Android',
    chPlatformVersion: '15.0.0',
    architecture: 'arm',
    uaOsToken: 'Linux; Android 15; Pixel 9',
    defaultCategory: 'mobile',
    isMobileOs: true,
  },
  {
    id: 'ios-18',
    name: 'iOS 18 (Chrome)',
    shortName: 'iOS 18',
    family: 'ios',
    platform: 'iPhone',
    chPlatform: 'iOS',
    chPlatformVersion: '18.2.0',
    architecture: 'arm',
    uaOsToken: 'iPhone; CPU iPhone OS 18_2 like Mac OS X',
    defaultCategory: 'mobile',
    isMobileOs: true,
  },
];

export const CHROME_VERSIONS: ChromeVersionProfile[] = [
  {
    major: 134,
    fullVersion: '134.0.6998.89',
    releaseDate: 'Mar 2025',
    channel: 'Stable',
    engineNote: 'Blink 134 · V8 13.4',
  },
  {
    major: 132,
    fullVersion: '132.0.6834.160',
    releaseDate: 'Jan 2025',
    channel: 'Stable',
    engineNote: 'Blink 132 · V8 13.2',
  },
  {
    major: 128,
    fullVersion: '128.0.6613.138',
    releaseDate: 'Aug 2024',
    channel: 'LTS',
    engineNote: 'Blink 128 · V8 12.8',
  },
  {
    major: 124,
    fullVersion: '124.0.6367.207',
    releaseDate: 'Apr 2024',
    channel: 'Legacy',
    engineNote: 'Blink 124 · V8 12.4',
  },
  {
    major: 118,
    fullVersion: '118.0.5993.117',
    releaseDate: 'Oct 2023',
    channel: 'Legacy',
    engineNote: 'Blink 118 · V8 11.8',
  },
  {
    major: 110,
    fullVersion: '110.0.5481.177',
    releaseDate: 'Feb 2023',
    channel: 'Legacy',
    engineNote: 'Blink 110 · V8 11.0',
  },
  {
    major: 100,
    fullVersion: '100.0.4896.127',
    releaseDate: 'Mar 2022',
    channel: 'Legacy',
    engineNote: 'Blink 100 · V8 10.0',
  },
];

export const DEVICE_PROFILES: DeviceProfile[] = [
  {
    id: 'desktop-hd',
    name: 'Desktop 1280×800',
    category: 'desktop',
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
    hasTouch: false,
    recommendedOs: 'windows-11',
  },
  {
    id: 'desktop-fhd',
    name: 'Desktop 1440×900',
    category: 'desktop',
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
    hasTouch: false,
    recommendedOs: 'macos-sequoia',
  },
  {
    id: 'laptop-compact',
    name: 'Laptop 1024×768',
    category: 'desktop',
    width: 1024,
    height: 768,
    deviceScaleFactor: 1,
    mobile: false,
    hasTouch: false,
    recommendedOs: 'ubuntu-24',
  },
  {
    id: 'ipad-air',
    name: 'iPad Air',
    category: 'tablet',
    width: 820,
    height: 1180,
    deviceScaleFactor: 2,
    mobile: true,
    hasTouch: true,
    recommendedOs: 'ios-18',
    uaModel: 'iPad',
  },
  {
    id: 'pixel-9',
    name: 'Pixel 9',
    category: 'mobile',
    width: 412,
    height: 915,
    deviceScaleFactor: 2.6,
    mobile: true,
    hasTouch: true,
    recommendedOs: 'android-15',
    uaModel: 'Pixel 9',
  },
  {
    id: 'iphone-15-pro',
    name: 'iPhone 15 Pro',
    category: 'mobile',
    width: 393,
    height: 852,
    deviceScaleFactor: 3,
    mobile: true,
    hasTouch: true,
    recommendedOs: 'ios-18',
    uaModel: 'iPhone',
  },
  {
    id: 'galaxy-s24',
    name: 'Galaxy S24',
    category: 'mobile',
    width: 360,
    height: 780,
    deviceScaleFactor: 3,
    mobile: true,
    hasTouch: true,
    recommendedOs: 'android-15',
    uaModel: 'SM-S921B',
  },
];

export const DEFAULT_ENVIRONMENT: SandboxEnvironment = {
  osId: 'windows-11',
  chromeMajor: 134,
  deviceId: 'desktop-hd',
  width: 1280,
  height: 800,
  orientation: 'landscape',
  deviceScaleFactor: 1,
};

export const QUICK_TEST_SITES = [
  {
    label: 'Example.com',
    url: 'https://example.com',
    description: 'Lightweight reference page for layout and header verification',
  },
  {
    label: 'HTTPBin User-Agent',
    url: 'https://httpbin.org/user-agent',
    description: 'Inspect the exact emulated Chrome User-Agent header',
  },
  {
    label: 'MDN Web Docs',
    url: 'https://developer.mozilla.org',
    description: 'Rich responsive documentation layout and typography',
  },
  {
    label: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Google_Chrome',
    description: 'Long-form page ideal for full-page screenshot testing',
  },
];

export function getOsProfile(osId: string): OsProfile {
  return OS_PROFILES.find((o) => o.id === osId) ?? OS_PROFILES[0];
}

export function getChromeVersion(major: number): ChromeVersionProfile {
  return (
    CHROME_VERSIONS.find((v) => v.major === major) ?? CHROME_VERSIONS[0]
  );
}

export function getDeviceProfile(deviceId: string): DeviceProfile {
  return DEVICE_PROFILES.find((d) => d.id === deviceId) ?? DEVICE_PROFILES[0];
}

export function clampViewportDimension(
  value: number,
  min: number,
  max: number
): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function resolveEffectiveDimensions(
  env: Pick<SandboxEnvironment, 'width' | 'height' | 'orientation' | 'deviceId'>
): { width: number; height: number } {
  const device = getDeviceProfile(env.deviceId);
  const rawW = clampViewportDimension(env.width || device.width, 320, 1920);
  const rawH = clampViewportDimension(env.height || device.height, 400, 1280);

  if (device.category === 'desktop') {
    return { width: rawW, height: rawH };
  }

  const shortSide = Math.min(rawW, rawH);
  const longSide = Math.max(rawW, rawH);
  if (env.orientation === 'landscape') {
    return { width: longSide, height: shortSide };
  }
  return { width: shortSide, height: longSide };
}

export function buildUserAgent(
  os: OsProfile,
  chrome: ChromeVersionProfile,
  device: DeviceProfile
): string {
  if (os.family === 'ios') {
    const token =
      device.category === 'tablet'
        ? 'iPad; CPU OS 18_2 like Mac OS X'
        : os.uaOsToken;
    return `Mozilla/5.0 (${token}) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/${chrome.fullVersion} Mobile/15E148 Safari/604.1`;
  }

  if (os.family === 'android' || device.mobile) {
    const model = device.uaModel || 'Pixel 9';
    const androidToken =
      os.family === 'android'
        ? `Linux; Android 15; ${model}`
        : os.uaOsToken;
    const mobileSuffix = device.category === 'tablet' ? '' : ' Mobile';
    return `Mozilla/5.0 (${androidToken}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chrome.fullVersion}${mobileSuffix} Safari/537.36`;
  }

  return `Mozilla/5.0 (${os.uaOsToken}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chrome.fullVersion} Safari/537.36`;
}

export function buildEmulationPayload(
  env: SandboxEnvironment
): EmulationPayload {
  const os = getOsProfile(env.osId);
  const chrome = getChromeVersion(env.chromeMajor);
  const device = getDeviceProfile(env.deviceId);
  const { width, height } = resolveEffectiveDimensions(env);
  const isMobile = device.mobile || os.isMobileOs;
  const hasTouch = device.hasTouch || os.isMobileOs;
  const dpr = Math.max(1, Math.min(3, env.deviceScaleFactor || device.deviceScaleFactor));
  const majorStr = String(chrome.major);

  return {
    userAgent: buildUserAgent(os, chrome, device),
    platform: os.platform,
    acceptLanguage: 'en-US,en;q=0.9',
    width,
    height,
    deviceScaleFactor: dpr,
    mobile: isMobile,
    hasTouch,
    userAgentMetadata: {
      brands: [
        { brand: 'Chromium', version: majorStr },
        { brand: 'Google Chrome', version: majorStr },
        { brand: 'Not.A/Brand', version: '99' },
      ],
      fullVersionList: [
        { brand: 'Chromium', version: chrome.fullVersion },
        { brand: 'Google Chrome', version: chrome.fullVersion },
        { brand: 'Not.A/Brand', version: '99.0.0.0' },
      ],
      fullVersion: chrome.fullVersion,
      platform: os.chPlatform,
      platformVersion: os.chPlatformVersion,
      architecture: os.architecture,
      model: isMobile ? device.uaModel || '' : '',
      mobile: isMobile,
    },
  };
}

/**
 * Maps client pointer coordinates inside a scaled viewport element to exact
 * CSS pixel coordinates inside the headless browser viewport.
 */
export function mapClientPointToViewport(params: {
  clientX: number;
  clientY: number;
  rectLeft: number;
  rectTop: number;
  rectWidth: number;
  rectHeight: number;
  viewportWidth: number;
  viewportHeight: number;
}): { x: number; y: number } {
  const {
    clientX,
    clientY,
    rectLeft,
    rectTop,
    rectWidth,
    rectHeight,
    viewportWidth,
    viewportHeight,
  } = params;

  if (rectWidth <= 0 || rectHeight <= 0) {
    return { x: 0, y: 0 };
  }

  const ratioX = (clientX - rectLeft) / rectWidth;
  const ratioY = (clientY - rectTop) / rectHeight;

  return {
    x: Math.max(0, Math.min(viewportWidth, Math.round(ratioX * viewportWidth))),
    y: Math.max(0, Math.min(viewportHeight, Math.round(ratioY * viewportHeight))),
  };
}
