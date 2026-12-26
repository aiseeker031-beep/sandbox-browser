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

function sanitizeEnvironment(input: unknown): SandboxEnvironment {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<
    string,
    unknown
  >;
  const os = getOsProfile(typeof raw.osId === 'string' ? raw.osId : DEFAULT_ENVIRONMENT.osId);
  const chrome = getChromeVersion(
    typeof raw.chromeMajor === 'number' ? raw.chromeMajor : DEFAULT_ENVIRONMENT.chromeMajor
  );
  const device = getDeviceProfile(
    typeof raw.deviceId === 'string' ? raw.deviceId : DEFAULT_ENVIRONMENT.deviceId
  );
  const width =
    typeof raw.width === 'number' && Number.isFinite(raw.width)
      ? Math.max(320, Math.min(1920, Math.round(raw.width)))
      : device.width;
  const height =
    typeof raw.height === 'number' && Number.isFinite(raw.height)
      ? Math.max(400, Math.min(1280, Math.round(raw.height)))
      : device.height;
  const orientation =
    raw.orientation === 'portrait' || raw.orientation === 'landscape'
      ? raw.orientation
      : device.category === 'desktop'
        ? 'landscape'
        : 'portrait';
  const deviceScaleFactor =
    typeof raw.deviceScaleFactor === 'number' && Number.isFinite(raw.deviceScaleFactor)
      ? Math.max(1, Math.min(3, raw.deviceScaleFactor))
      : device.deviceScaleFactor;

  return {
    osId: os.id,
    chromeMajor: chrome.major,
    deviceId: device.id,
    width,
    height,
    orientation,
    deviceScaleFactor,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      url?: string;
      diagnostic?: boolean;
      environment?: unknown;
    };

    const environment = sanitizeEnvironment(body.environment);
    const manager = getSandboxManager();
    const session = await manager.createSession(environment);

    try {
      if (body.diagnostic) {
        const snap = await session.loadDiagnosticPage();
        return NextResponse.json({ session: snap }, { status: 201 });
      }
      if (typeof body.url === 'string' && body.url.trim()) {
        const snap = await session.navigate(body.url);
        return NextResponse.json({ session: snap }, { status: 201 });
      }
      return NextResponse.json(
        { session: session.getSnapshot() },
        { status: 201 }
      );
    } catch (navErr) {
      // Keep the session alive or return error cleanly
      const message =
        navErr instanceof Error ? navErr.message : 'Unable to load URL';
      return NextResponse.json(
        {
          error: message,
          session: session.getSnapshot(),
        },
        { status: 400 }
      );
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to start sandbox session';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('sessionId') || '';
  if (!sessionId) {
    return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 });
  }
  const manager = getSandboxManager();
  await manager.destroySession(sessionId);
  return NextResponse.json({ ok: true });
}
