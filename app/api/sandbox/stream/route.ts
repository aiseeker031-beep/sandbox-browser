import { NextRequest } from 'next/server';
import { getSandboxManager } from '@/lib/sandbox-manager';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('sessionId') || '';
  const manager = getSandboxManager();
  const session = manager.getSession(sessionId);

  if (!session) {
    return new Response(
      JSON.stringify({ error: 'Sandbox session not found or expired.' }),
      {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeat: NodeJS.Timeout | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const sendSse = (payload: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        } catch {
          // Stream closed
        }
      };

      unsubscribe = session.subscribe((evt) => {
        sendSse(evt);
        if (evt.type === 'closed') {
          try {
            controller.close();
          } catch {
            // Already closed
          }
        }
      });

      heartbeat = setInterval(() => {
        try {
          session.touch();
          controller.enqueue(encoder.encode(': keepalive\n\n'));
        } catch {
          if (heartbeat) clearInterval(heartbeat);
        }
      }, 15_000);
    },
    cancel() {
      if (unsubscribe) unsubscribe();
      if (heartbeat) clearInterval(heartbeat);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
