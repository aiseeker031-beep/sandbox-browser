import { EmulationPayload, getChromeVersion, getDeviceProfile, getOsProfile, SandboxEnvironment } from './sandbox-profiles';

/**
 * Generates a self-contained static HTML diagnostic document rendered inside
 * the real headless Chromium sandbox so users can inspect live emulated
 * Chrome version, OS platform, Client Hints, viewport metrics, touch support,
 * and test real mouse/keyboard/scroll interactions without external dependencies.
 */
export function buildDiagnosticDocumentHtml(
  env: SandboxEnvironment,
  emulation: EmulationPayload
): string {
  const os = getOsProfile(env.osId);
  const chrome = getChromeVersion(env.chromeMajor);
  const device = getDeviceProfile(env.deviceId);

  const escapeHtml = (str: string) =>
    str
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Chrome ${chrome.major} on ${escapeHtml(os.name)} — Sandbox Inspector</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 32px 24px 64px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #ffffff;
      color: #202124;
      line-height: 1.5;
    }
    .wrap { max-width: 820px; margin: 0 auto; }
    .eyebrow {
      font-size: 12px;
      color: #5f6368;
      margin-bottom: 6px;
    }
    h1 {
      margin: 0 0 8px;
      font-size: 28px;
      font-weight: 600;
      letter-spacing: -0.02em;
      color: #1f1f1f;
    }
    .sub {
      margin: 0 0 28px;
      color: #5f6368;
      font-size: 14px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
      margin-bottom: 24px;
    }
    .card {
      border: 1px solid #dadce0;
      border-radius: 10px;
      padding: 14px 16px;
      background: #f8f9fa;
    }
    .label {
      font-size: 11px;
      color: #5f6368;
      margin-bottom: 4px;
    }
    .val {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      color: #202124;
      word-break: break-word;
    }
    .section-title {
      font-size: 14px;
      font-weight: 600;
      margin: 24px 0 10px;
      color: #202124;
    }
    .ua-box {
      border: 1px solid #dadce0;
      border-radius: 10px;
      padding: 14px 16px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12.5px;
      background: #f8f9fa;
      color: #174ea6;
      word-break: break-all;
    }
    .interactive {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      border: 1px solid #dadce0;
      border-radius: 10px;
      padding: 16px;
      background: #ffffff;
    }
    button {
      background: #1a73e8;
      color: #ffffff;
      border: none;
      border-radius: 6px;
      padding: 9px 16px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
    }
    button:hover { background: #1557b0; }
    button.secondary {
      background: #f1f3f4;
      color: #202124;
    }
    input[type="text"] {
      flex: 1;
      min-width: 200px;
      padding: 8px 12px;
      border: 1px solid #dadce0;
      border-radius: 6px;
      font-size: 13px;
      outline: none;
    }
    input[type="text"]:focus { border-color: #1a73e8; }
    .counter-readout {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      color: #137333;
      font-weight: 600;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
      margin-top: 8px;
    }
    th, td {
      text-align: left;
      padding: 10px 12px;
      border-bottom: 1px solid #e8eaed;
    }
    th { color: #5f6368; font-weight: 500; width: 38%; }
    td { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #202124; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="eyebrow">Live Sandbox Environment Verification · ${escapeHtml(os.name)} · Chrome ${chrome.major}</div>
    <h1>Chrome ${chrome.major} · ${escapeHtml(os.name)}</h1>
    <p class="sub">
      Running inside an isolated headless Chromium session emulating <strong>${escapeHtml(device.name)}</strong> (${emulation.width}×${emulation.height} @ ${emulation.deviceScaleFactor}x).
    </p>

    <div class="grid">
      <div class="card">
        <div class="label">Viewport (window.innerWidth × innerHeight)</div>
        <div class="val" id="viewport-val">—</div>
      </div>
      <div class="card">
        <div class="label">navigator.platform</div>
        <div class="val" id="platform-val">—</div>
      </div>
      <div class="card">
        <div class="label">Device Pixel Ratio &amp; Touch</div>
        <div class="val" id="dpr-val">—</div>
      </div>
    </div>

    <div class="section-title">Detected navigator.userAgent</div>
    <div class="ua-box" id="ua-val">—</div>

    <div class="section-title">Interactive Stream Verification</div>
    <div class="interactive">
      <button id="click-btn" type="button">Test Live Click</button>
      <span class="counter-readout" id="click-count">Clicks: 0</span>
      <input id="type-input" type="text" placeholder="Click here and type to verify keyboard forwarding..." />
      <button id="theme-btn" type="button" class="secondary">Toggle Contrast</button>
    </div>

    <div class="section-title">Browser Capabilities &amp; Client Hints</div>
    <table>
      <tbody>
        <tr><th>Emulated Chrome Release</th><td>${escapeHtml(chrome.fullVersion)} (${escapeHtml(chrome.releaseDate)})</td></tr>
        <tr><th>navigator.userAgentData.platform</th><td id="ch-platform">—</td></tr>
        <tr><th>navigator.userAgentData.mobile</th><td id="ch-mobile">—</td></tr>
        <tr><th>navigator.userAgentData.brands</th><td id="ch-brands">—</td></tr>
        <tr><th>CSS pointer / hover media query</th><td id="media-val">—</td></tr>
        <tr><th>Window Screen Dimensions</th><td id="screen-val">—</td></tr>
      </tbody>
    </table>
  </div>
  <script>
    (function () {
      function renderMetrics() {
        var viewportEl = document.getElementById('viewport-val');
        var platformEl = document.getElementById('platform-val');
        var dprEl = document.getElementById('dpr-val');
        var uaEl = document.getElementById('ua-val');
        var screenEl = document.getElementById('screen-val');
        var mediaEl = document.getElementById('media-val');
        if (!viewportEl) return;

        viewportEl.textContent = window.innerWidth + ' × ' + window.innerHeight + ' px';
        platformEl.textContent = navigator.platform || 'n/a';
        dprEl.textContent = window.devicePixelRatio + 'x · maxTouchPoints=' + navigator.maxTouchPoints;
        uaEl.textContent = navigator.userAgent;
        screenEl.textContent = screen.width + ' × ' + screen.height;
        var coarse = window.matchMedia('(pointer: coarse)').matches ? 'coarse (touch)' : 'fine (mouse)';
        var hover = window.matchMedia('(hover: hover)').matches ? 'hover' : 'none';
        mediaEl.textContent = 'pointer: ' + coarse + ' · hover: ' + hover;
        if (navigator.userAgentData) {
          document.getElementById('ch-platform').textContent = navigator.userAgentData.platform || 'n/a';
          document.getElementById('ch-mobile').textContent = String(navigator.userAgentData.mobile);
          document.getElementById('ch-brands').textContent = (navigator.userAgentData.brands || []).map(function (b) { return b.brand + '/' + b.version; }).join(', ');
        } else {
          document.getElementById('ch-platform').textContent = 'Unavailable';
          document.getElementById('ch-mobile').textContent = 'Unavailable';
          document.getElementById('ch-brands').textContent = 'Unavailable';
        }
      }
      var clicks = 0;
      document.getElementById('click-btn').addEventListener('click', function () {
        clicks += 1;
        document.getElementById('click-count').textContent = 'Clicks: ' + clicks;
      });
      var dark = false;
      document.getElementById('theme-btn').addEventListener('click', function () {
        dark = !dark;
        document.body.style.background = dark ? '#202124' : '#ffffff';
        document.body.style.color = dark ? '#e8eaed' : '#202124';
      });
      window.addEventListener('resize', renderMetrics);
      renderMetrics();
    })();
  </script>
</body>
</html>`;
}
