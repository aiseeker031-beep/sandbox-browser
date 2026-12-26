import { spawn, ChildProcess } from 'node:child_process';
import fs from 'node:fs';

interface PendingCall {
  resolve: (value: Record<string, unknown>) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

type EventHandler = (params: Record<string, unknown>) => void;

const CHROMIUM_CANDIDATES = [
  '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
];

export function resolveChromiumBinary(): string {
  for (const candidate of CHROMIUM_CANDIDATES) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error('Headless Chromium binary is not available in this environment.');
}

export class CdpClient {
  private ws: WebSocket;
  private nextId = 1;
  private pending = new Map<number, PendingCall>();
  private listeners = new Map<string, Set<EventHandler>>();
  private closed = false;

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        if (typeof msg.id === 'number') {
          const call = this.pending.get(msg.id);
          if (call) {
            clearTimeout(call.timer);
            this.pending.delete(msg.id);
            if (msg.error) {
              call.reject(new Error(msg.error.message || 'CDP command error'));
            } else {
              call.resolve(msg.result || {});
            }
          }
        } else if (typeof msg.method === 'string') {
          const handlers = this.listeners.get(msg.method);
          if (handlers) {
            for (const fn of handlers) {
              try {
                fn(msg.params || {});
              } catch {
                // Ignore individual handler failures
              }
            }
          }
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.addEventListener('close', () => {
      this.closed = true;
      for (const [, call] of this.pending) {
        clearTimeout(call.timer);
        call.reject(new Error('CDP WebSocket closed'));
      }
      this.pending.clear();
    });
  }

  static async connect(wsUrl: string): Promise<CdpClient> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error('Timed out connecting to Chromium DevTools'));
      }, 8000);

      ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve(new CdpClient(ws));
      });

      ws.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new Error('Failed to open Chromium DevTools WebSocket'));
      });
    });
  }

  send(
    method: string,
    params: Record<string, unknown> = {},
    timeoutMs = 15000
  ): Promise<Record<string, unknown>> {
    if (this.closed) {
      return Promise.reject(new Error('CDP connection is already closed'));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP call ${method} timed out`));
      }, timeoutMs);

      this.pending.set(id, { resolve, reject, timer });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  on(event: string, handler: EventHandler): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
    };
  }

  close() {
    if (!this.closed) {
      this.closed = true;
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
    }
  }
}

export interface SpawnedBrowser {
  process: ChildProcess;
  port: number;
  pageClient: CdpClient;
  close: () => Promise<void>;
}

export async function launchHeadlessChromium(): Promise<SpawnedBrowser> {
  const binary = resolveChromiumBinary();
  const proc = spawn(
    binary,
    [
      '--headless',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--disable-background-networking',
      '--disable-sync',
      '--disable-extensions',
      '--no-first-run',
      '--mute-audio',
      '--hide-scrollbars',
      '--remote-debugging-port=0',
      'about:blank',
    ],
    {
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    }
  );

  const port = await new Promise<number>((resolve, reject) => {
    let settled = false;
    let stderrBuf = '';

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        proc.kill('SIGKILL');
        reject(new Error('Timed out starting headless Chromium'));
      }
    }, 10000);

    proc.stderr?.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString();
      const match = stderrBuf.match(/ws:\/\/127\.0\.0\.1:(\d+)\/devtools\/browser\//);
      if (match && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });

    proc.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Chromium exited early with code ${code ?? 'unknown'}`));
      }
    });

    proc.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });
  });

  // Retrieve or create a page target
  let wsPageUrl: string | null = null;
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = (await res.json()) as Array<{
        type: string;
        webSocketDebuggerUrl?: string;
      }>;
      const pageTarget = targets.find(
        (t) => t.type === 'page' && t.webSocketDebuggerUrl
      );
      if (pageTarget?.webSocketDebuggerUrl) {
        wsPageUrl = pageTarget.webSocketDebuggerUrl;
        break;
      }
    } catch {
      // Retry briefly while HTTP endpoint initializes
    }
    await new Promise((r) => setTimeout(r, 120));
  }

  if (!wsPageUrl) {
    proc.kill('SIGKILL');
    throw new Error('Could not locate Chromium page target');
  }

  const pageClient = await CdpClient.connect(wsPageUrl);

  const close = async () => {
    pageClient.close();
    if (!proc.killed) {
      proc.kill('SIGTERM');
      setTimeout(() => {
        if (!proc.killed) {
          try {
            proc.kill('SIGKILL');
          } catch {
            // Ignore
          }
        }
      }, 800);
    }
  };

  return { process: proc, port, pageClient, close };
}
