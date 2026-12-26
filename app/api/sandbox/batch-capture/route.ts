import { NextRequest, NextResponse } from 'next/server';
import { launchHeadlessChromium } from '@/lib/cdp-client';
import {
  buildEmulationPayload,
  getChromeVersion,
  getDeviceProfile,
  getOsProfile,
  SandboxEnvironment,
} from '@/lib/sandbox-profiles';
import { assertSafePublicUrl } from '@/lib/server-url-guard';
import { buildDiagnosticDocumentHtml } from '@/lib/diagnostic-page';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface BatchTargetInput {
  osId: string;
  chromeMajor: number;
  deviceId: string;
  orientation?: 'portrait' | 'landscape';
  fullPage?: boolean;
}

export interface BatchCaptureItem {
  id: string;
  url: string;
  title: string;
  dataUrl: string;
  width: number;
  height: number;
  fullPage: boolean;
  capturedAt: string;
  environment: SandboxEnvironment;
  error?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      url?: string;
      diagnostic?: boolean;
      targets?: BatchTargetInput[];
    };

    const useDiagnostic = Boolean(body.diagnostic);
    let safeUrl = 'chrome://sandbox-inspector';

    if (!useDiagnostic) {
      const verdict = await assertSafePublicUrl(String(body.url || ''));
      if (!verdict.ok) {
        return NextResponse.json({ error: verdict.reason }, { status: 400 });
      }
      safeUrl = verdict.url;
    }

    const rawTargets = Array.isArray(body.targets) ? body.targets : [];
    if (rawTargets.length === 0) {
      return NextResponse.json(
        { error: 'Select at least one environment target to capture.' },
        { status: 400 }
      );
    }

    const targets = rawTargets.slice(0, 6);
    const browser = await launchHeadlessChromium();
    const results: BatchCaptureItem[] = [];

    try {
      const cdp = browser.pageClient;
      await cdp.send('Page.enable');
      await cdp.send('Network.enable');
      await cdp.send('Runtime.enable');

      const frameTree = await cdp.send('Page.getFrameTree');
      const mainFrameId = (frameTree.frameTree as { frame?: { id?: string } })
        ?.frame?.id;

      await cdp.send('Fetch.enable', {
        patterns: [{ urlPattern: 'http://*' }, { urlPattern: 'https://*' }],
      });

      cdp.on('Fetch.requestPaused', async (params) => {
        const requestId = String(params.requestId || '');
        const reqObj = params.request as { url?: string } | undefined;
        if (!requestId) return;
        try {
          const v = await assertSafePublicUrl(reqObj?.url || '');
          if (!v.ok) {
            await cdp.send('Fetch.failRequest', {
              requestId,
              errorReason: 'BlockedByClient',
            });
            return;
          }
          await cdp.send('Fetch.continueRequest', { requestId });
        } catch {
          await cdp
            .send('Fetch.failRequest', { requestId, errorReason: 'Failed' })
            .catch(() => {});
        }
      });

      for (const target of targets) {
        const os = getOsProfile(target.osId);
        const chrome = getChromeVersion(Number(target.chromeMajor));
        const device = getDeviceProfile(target.deviceId);
        const env: SandboxEnvironment = {
          osId: os.id,
          chromeMajor: chrome.major,
          deviceId: device.id,
          width: device.width,
          height: device.height,
          orientation:
            target.orientation ??
            (device.category === 'desktop' ? 'landscape' : 'portrait'),
          deviceScaleFactor: device.deviceScaleFactor,
        };
        const emu = buildEmulationPayload(env);

        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width: emu.width,
          height: emu.height,
          deviceScaleFactor: emu.deviceScaleFactor,
          mobile: emu.mobile,
          screenWidth: emu.width,
          screenHeight: emu.height,
        });
        await cdp.send('Emulation.setUserAgentOverride', {
          userAgent: emu.userAgent,
          acceptLanguage: emu.acceptLanguage,
          platform: emu.platform,
          userAgentMetadata: emu.userAgentMetadata,
        });
        await cdp.send(
          'Emulation.setTouchEmulationEnabled',
          emu.hasTouch
            ? { enabled: true, maxTouchPoints: 5 }
            : { enabled: false }
        );

        let title = `Chrome ${chrome.major} · ${os.shortName}`;

        if (useDiagnostic && mainFrameId) {
          const html = buildDiagnosticDocumentHtml(env, emu);
          await cdp.send('Page.setDocumentContent', {
            frameId: mainFrameId,
            html,
          });
          await new Promise((r) => setTimeout(r, 200));
        } else {
          let loadResolve: (() => void) | null = null;
          const loadDone = new Promise<void>((resolve) => {
            loadResolve = resolve;
          });
          const offLoad = cdp.on('Page.loadEventFired', () => {
            loadResolve?.();
          });

          const navRes = await cdp.send('Page.navigate', { url: safeUrl });
          if (typeof navRes.errorText === 'string' && navRes.errorText) {
            offLoad();
            results.push({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              url: safeUrl,
              title: 'Navigation Error',
              dataUrl: '',
              width: emu.width,
              height: emu.height,
              fullPage: Boolean(target.fullPage),
              capturedAt: new Date().toISOString(),
              environment: env,
              error: `Navigation failed (${navRes.errorText})`,
            });
            continue;
          }

          await Promise.race([
            loadDone,
            new Promise<void>((r) => setTimeout(r, 8000)),
          ]);
          offLoad();
          await new Promise((r) => setTimeout(r, 350));

          const titleRes = await cdp
            .send('Runtime.evaluate', {
              expression: 'document.title',
              returnByValue: true,
            })
            .catch(() => ({} as Record<string, unknown>));
          const t = (titleRes.result as { value?: string } | undefined)?.value;
          if (t && t.trim()) title = t.trim();
        }

        let shotParams: Record<string, unknown> = {
          format: 'png',
          fromSurface: true,
        };
        let shotW = emu.width;
        let shotH = emu.height;

        if (target.fullPage) {
          try {
            const metrics = await cdp.send('Page.getLayoutMetrics');
            const contentSize = metrics.cssContentSize as
              | { width?: number; height?: number }
              | undefined;
            if (contentSize?.width && contentSize?.height) {
              shotW = Math.max(emu.width, Math.min(2000, Math.round(contentSize.width)));
              shotH = Math.max(emu.height, Math.min(4000, Math.round(contentSize.height)));
              shotParams = {
                format: 'png',
                fromSurface: true,
                captureBeyondViewport: true,
                clip: { x: 0, y: 0, width: shotW, height: shotH, scale: 1 },
              };
            }
          } catch {
            // Fallback to viewport capture
          }
        }

        const shot = await cdp.send('Page.captureScreenshot', shotParams, 20000);
        const b64 = String(shot.data || '');

        results.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          url: safeUrl,
          title,
          dataUrl: `data:image/png;base64,${b64}`,
          width: shotW,
          height: shotH,
          fullPage: Boolean(target.fullPage),
          capturedAt: new Date().toISOString(),
          environment: env,
        });
      }

      return NextResponse.json({ captures: results });
    } finally {
      await browser.close();
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Automated batch capture failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
