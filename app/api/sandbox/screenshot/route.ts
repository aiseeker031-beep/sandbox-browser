import { NextRequest, NextResponse } from 'next/server';
import { getSandboxManager } from '@/lib/sandbox-manager';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      sessionId?: string;
      fullPage?: boolean;
    };
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId : '';
    const manager = getSandboxManager();
    const session = manager.getSession(sessionId);

    if (!session) {
      return NextResponse.json(
        { error: 'Active sandbox session not found.' },
        { status: 404 }
      );
    }

    const capture = await session.captureScreenshot(Boolean(body.fullPage));
    return NextResponse.json({ capture });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to capture screenshot';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
