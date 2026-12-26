import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmulationPayload,
  mapClientPointToViewport,
  resolveEffectiveDimensions,
  DEFAULT_ENVIRONMENT,
} from './sandbox-profiles';
import {
  isPrivateOrReservedIp,
  validateSandboxUrl,
} from './url-security';

test('validateSandboxUrl accepts and normalizes public web URLs', () => {
  const res1 = validateSandboxUrl('example.com');
  assert.equal(res1.valid, true);
  assert.equal(res1.normalizedUrl, 'https://example.com/');

  const res2 = validateSandboxUrl('http://developer.mozilla.org/en-US/docs');
  assert.equal(res2.valid, true);
  assert.equal(res2.normalizedUrl, 'http://developer.mozilla.org/en-US/docs');
});

test('validateSandboxUrl blocks dangerous schemes, localhost, private IPs, and metadata endpoints', () => {
  const blockedInputs = [
    '',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'data:text/html,<script>alert(1)</script>',
    'http://localhost:3000',
    'http://127.0.0.1/admin',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.5',
    'http://192.168.1.1',
    'http://172.16.4.2',
    'http://[::1]:8080',
    'http://metadata.google.internal/computeMetadata/v1/',
    'https://user:pass@example.com',
    'http://2130706433',
  ];

  for (const input of blockedInputs) {
    const result = validateSandboxUrl(input);
    assert.equal(result.valid, false, `Expected "${input}" to be blocked`);
  }
});

test('isPrivateOrReservedIp accurately distinguishes private and public IPs', () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('10.24.0.1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('fc00::1'), true);
  assert.equal(isPrivateOrReservedIp('93.184.216.34'), false);
  assert.equal(isPrivateOrReservedIp('1.1.1.1'), false);
});

test('buildEmulationPayload generates accurate Chrome version, OS, and Client Hints', () => {
  const win134 = buildEmulationPayload({
    ...DEFAULT_ENVIRONMENT,
    osId: 'windows-11',
    chromeMajor: 134,
    deviceId: 'desktop-hd',
  });
  assert.match(win134.userAgent, /Windows NT 10\.0; Win64; x64/);
  assert.match(win134.userAgent, /Chrome\/134\.0\.6998\.89/);
  assert.equal(win134.platform, 'Win32');
  assert.equal(win134.mobile, false);
  assert.equal(win134.userAgentMetadata.platform, 'Windows');

  const ios118 = buildEmulationPayload({
    ...DEFAULT_ENVIRONMENT,
    osId: 'ios-18',
    chromeMajor: 118,
    deviceId: 'iphone-15-pro',
    width: 393,
    height: 852,
    orientation: 'portrait',
    deviceScaleFactor: 3,
  });
  assert.match(ios118.userAgent, /CriOS\/118\.0\.5993\.117/);
  assert.equal(ios118.mobile, true);
  assert.equal(ios118.hasTouch, true);
  assert.equal(ios118.width, 393);
  assert.equal(ios118.height, 852);
});

test('resolveEffectiveDimensions handles portrait and landscape rotation on mobile devices', () => {
  const portrait = resolveEffectiveDimensions({
    deviceId: 'pixel-9',
    width: 412,
    height: 915,
    orientation: 'portrait',
  });
  assert.deepEqual(portrait, { width: 412, height: 915 });

  const landscape = resolveEffectiveDimensions({
    deviceId: 'pixel-9',
    width: 412,
    height: 915,
    orientation: 'landscape',
  });
  assert.deepEqual(landscape, { width: 915, height: 412 });
});

test('mapClientPointToViewport maps scaled canvas coordinates accurately and clamps bounds', () => {
  const center = mapClientPointToViewport({
    clientX: 350,
    clientY: 250,
    rectLeft: 100,
    rectTop: 50,
    rectWidth: 500,
    rectHeight: 400,
    viewportWidth: 1280,
    viewportHeight: 800,
  });
  assert.deepEqual(center, { x: 640, y: 400 });

  const clamped = mapClientPointToViewport({
    clientX: -50,
    clientY: 900,
    rectLeft: 100,
    rectTop: 50,
    rectWidth: 500,
    rectHeight: 400,
    viewportWidth: 1280,
    viewportHeight: 800,
  });
  assert.deepEqual(clamped, { x: 0, y: 800 });
});
