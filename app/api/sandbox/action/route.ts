import { NextRequest, NextResponse } from 'next/server';
import { getSandboxManager } from '@/lib/sandbox-manager';
import {
  DEFAULT_ENVIRONMENT,
  getChromeVersion,
  getDeviceProfile,
  getOsProfile,
  SandboxEnvironment,
} from '@/lib/sandbox-profiles';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId : '';
    const action = typeof body.action === 'string' ? body.action : '';

    const manager = getSandboxManager();
    const session = manager.getSession(sessionId);
    if (!session) {
      return NextResponse.json(
        { error: 'Sandbox session expired. Launch a URL to reconnect.' },
        { status: 404 }
      );
    }

    switch (action) {
      case 'navigate': {
        const url = typeof body.url === 'string' ? body.url : '';
        try {
          const snap = await session.navigate(url);
          return NextResponse.json({ session: snap });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Blocked URL';
          return NextResponse.json(
            { error: msg, session: session.getSnapshot() },
            { status: 400 }
          );
        }
      }

      case 'diagnostic': {
        const snap = await session.loadDiagnosticPage();
        return NextResponse.json({ session: snap });
      }

      case 'reload': {
        const snap = await session.reload();
        return NextResponse.json({ session: snap });
      }

      case 'back': {
        const snap = await session.goBack();
        return NextResponse.json({ session: snap });
      }

      case 'forward': {
        const snap = await session.goForward();
        return NextResponse.json({ session: snap });
      }

      case 'emulate': {
        const raw = (typeof body.environment === 'object' && body.environment !== null
          ? body.environment
          : {}) as Record<string, unknown>;
        const os = getOsProfile(
          typeof raw.osId === 'string' ? raw.osId : DEFAULT_ENVIRONMENT.osId
        );
        const chrome = getChromeVersion(
          typeof raw.chromeMajor === 'number'
            ? raw.chromeMajor
            : DEFAULT_ENVIRONMENT.chromeMajor
        );
        const device = getDeviceProfile(
          typeof raw.deviceId === 'string'
            ? raw.deviceId
            : DEFAULT_ENVIRONMENT.deviceId
        );
        const nextEnv: SandboxEnvironment = {
          osId: os.id,
          chromeMajor: chrome.major,
          deviceId: device.id,
          width:
            typeof raw.width === 'number' && Number.isFinite(raw.width)
              ? Math.max(320, Math.min(1920, Math.round(raw.width)))
              : device.width,
          height:
            typeof raw.height === 'number' && Number.isFinite(raw.height)
              ? Math.max(400, Math.min(1280, Math.round(raw.height)))
              : device.height,
          orientation:
            raw.orientation === 'portrait' || raw.orientation === 'landscape'
              ? raw.orientation
              : device.category === 'desktop'
                ? 'landscape'
                : 'portrait',
          deviceScaleFactor:
            typeof raw.deviceScaleFactor === 'number' &&
            Number.isFinite(raw.deviceScaleFactor)
              ? Math.max(1, Math.min(3, raw.deviceScaleFactor))
              : device.deviceScaleFactor,
        };
        await session.applyEmulation(nextEnv);
        return NextResponse.json({ session: session.getSnapshot() });
      }

      case 'pointer': {
        const kind = body.kind;
        if (
          kind !== 'click' &&
          kind !== 'move' &&
          kind !== 'down' &&
          kind !== 'up' &&
          kind !== 'wheel'
        ) {
          return NextResponse.json({ error: 'Invalid pointer kind' }, { status: 400 });
        }
        await session.dispatchPointer({
          kind,
          x: Number(body.x || 0),
          y: Number(body.y || 0),
          button:
            body.button === 'right' || body.button === 'middle'
              ? body.button
              : 'left',
          deltaX: Number(body.deltaX || 0),
          deltaY: Number(body.deltaY || 0),
        });
        return NextResponse.json({ ok: true });
      }

      case 'key': {
        const key = typeof body.key === 'string' ? body.key : '';
        if (!key) {
          return NextResponse.json({ error: 'Missing key' }, { status: 400 });
        }
        await session.dispatchKey({
          key,
          code: typeof body.code === 'string' ? body.code : undefined,
        });
        return NextResponse.json({ ok: true });
      }

      default:
        return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Action failed in sandbox';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
