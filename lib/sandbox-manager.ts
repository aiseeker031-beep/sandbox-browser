import crypto from 'node:crypto';
import { launchHeadlessChromium, SpawnedBrowser } from './cdp-client';
import {
  buildEmulationPayload,
  DEFAULT_ENVIRONMENT,
  EmulationPayload,
  SandboxEnvironment,
} from './sandbox-profiles';
import { assertSafePublicUrl } from './server-url-guard';
import { buildDiagnosticDocumentHtml } from './diagnostic-page';

export type StreamEvent =
  | {
      type: 'frame';
      data: string;
      width: number;
      height: number;
      timestamp: number;
    }
  | {
      type: 'meta';
      url: string;
      title: string;
      loading: boolean;
      canGoBack: boolean;
      canGoForward: boolean;
      error?: string | null;
      environment: SandboxEnvironment;
      emulation: EmulationPayload;
    }
  | {
      type: 'closed';
      reason: string;
    };

type StreamSubscriber = (event: StreamEvent) => void;

export interface SessionSnapshot {
  sessionId: string;
  url: string;
  title: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  error: string | null;
  environment: SandboxEnvironment;
  emulation: EmulationPayload;
  isDiagnostic: boolean;
}

class SandboxSession {
  readonly id: string;
  private browser: SpawnedBrowser;
  private subscribers = new Set<StreamSubscriber>();
  private lastFrame: { data: string; width: number; height: number; timestamp: number } | null = null;
  private environment: SandboxEnvironment;
  private emulation: EmulationPayload;
  private currentUrl = 'about:blank';
  private currentTitle = 'New Tab';
  private loading = false;
  private canGoBack = false;
  private canGoForward = false;
  private lastError: string | null = null;
  private isDiagnostic = false;
  private closed = false;
  private screencastRunning = false;
  private mainFrameId: string | null = null;
  lastActivityAt = Date.now();

  private constructor(
    id: string,
    browser: SpawnedBrowser,
    env: SandboxEnvironment,
    emulation: EmulationPayload
  ) {
    this.id = id;
    this.browser = browser;
    this.environment = env;
    this.emulation = emulation;
  }

  static async create(
    initialEnv: SandboxEnvironment
  ): Promise<SandboxSession> {
    const id = crypto.randomBytes(24).toString('hex');
    const browser = await launchHeadlessChromium();
    const emulation = buildEmulationPayload(initialEnv);
    const session = new SandboxSession(id, browser, initialEnv, emulation);

    try {
      await session.initialize();
      return session;
    } catch (err) {
      await session.close('Initialization failed');
      throw err;
    }
  }

  private async initialize() {
    const cdp = this.browser.pageClient;
    await cdp.send('Page.enable');
    await cdp.send('Network.enable');
    await cdp.send('Runtime.enable');

    // Obtain main frame ID for safe diagnostic rendering
    const frameTree = await cdp.send('Page.getFrameTree');
    const frame = (frameTree.frameTree as { frame?: { id?: string } })?.frame;
    if (frame?.id) {
      this.mainFrameId = frame.id;
    }

    // Intercept all network requests to block redirects/subresources targeting private/internal networks
    await cdp.send('Fetch.enable', {
      patterns: [
        { urlPattern: 'http://*' },
        { urlPattern: 'https://*' },
      ],
    });

    cdp.on('Fetch.requestPaused', async (params) => {
      const requestId = String(params.requestId || '');
      const req = params.request as { url?: string } | undefined;
      const reqUrl = req?.url || '';
      if (!requestId) return;

      try {
        const verdict = await assertSafePublicUrl(reqUrl);
        if (!verdict.ok) {
          await cdp.send('Fetch.failRequest', {
            requestId,
            errorReason: 'BlockedByClient',
          });
          return;
        }
        await cdp.send('Fetch.continueRequest', { requestId });
      } catch {
        try {
          await cdp.send('Fetch.failRequest', {
            requestId,
            errorReason: 'Failed',
          });
        } catch {
          // Ignore if request already finalized
        }
      }
    });

    // Listen to screencast frames
    cdp.on('Page.screencastFrame', async (params) => {
      const data = String(params.data || '');
      const frameSessionId = Number(params.sessionId);
      if (Number.isFinite(frameSessionId)) {
        cdp.send('Page.screencastFrameAck', { sessionId: frameSessionId }).catch(() => {});
      }
      if (data) {
        const frameEvt: StreamEvent = {
          type: 'frame',
          data,
          width: this.emulation.width,
          height: this.emulation.height,
          timestamp: Date.now(),
        };
        this.lastFrame = {
          data,
          width: this.emulation.width,
          height: this.emulation.height,
          timestamp: frameEvt.timestamp,
        };
        this.broadcast(frameEvt);
      }
    });

    cdp.on('Page.frameStartedLoading', (params) => {
      if (!this.mainFrameId || params.frameId === this.mainFrameId) {
        this.loading = true;
        this.broadcastMeta();
      }
    });

    cdp.on('Page.frameNavigated', async (params) => {
      const navFrame = params.frame as { id?: string; parentId?: string; url?: string } | undefined;
      if (navFrame && !navFrame.parentId && navFrame.url) {
        if (!this.isDiagnostic && navFrame.url !== 'about:blank') {
          this.currentUrl = navFrame.url;
        }
        await this.syncNavigationState();
      }
    });

    cdp.on('Page.loadEventFired', async () => {
      this.loading = false;
      await this.syncNavigationState();
      await this.pushFreshFrame();
    });

    cdp.on('Page.frameStoppedLoading', async (params) => {
      if (!this.mainFrameId || params.frameId === this.mainFrameId) {
        this.loading = false;
        await this.syncNavigationState();
        await this.pushFreshFrame();
      }
    });

    await this.applyEmulation(this.environment);
    await this.startScreencast();
  }

  private async startScreencast() {
    if (this.closed) return;
    try {
      if (this.screencastRunning) {
        await this.browser.pageClient.send('Page.stopScreencast').catch(() => {});
      }
      await this.browser.pageClient.send('Page.startScreencast', {
        format: 'jpeg',
        quality: 80,
        maxWidth: Math.min(1440, this.emulation.width),
        maxHeight: Math.min(1080, this.emulation.height),
        everyNthFrame: 1,
      });
      this.screencastRunning = true;
    } catch {
      this.screencastRunning = false;
    }
  }

  async pushFreshFrame() {
    if (this.closed) return;
    try {
      const res = await this.browser.pageClient.send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 82,
      });
      const data = String(res.data || '');
      if (data) {
        const ts = Date.now();
        this.lastFrame = {
          data,
          width: this.emulation.width,
          height: this.emulation.height,
          timestamp: ts,
        };
        this.broadcast({
          type: 'frame',
          data,
          width: this.emulation.width,
          height: this.emulation.height,
          timestamp: ts,
        });
      }
    } catch {
      // Ignore transient capture errors during navigation
    }
  }

  private async syncNavigationState() {
    if (this.closed) return;
    try {
      const hist = await this.browser.pageClient.send('Page.getNavigationHistory');
      const currentIndex = Number(hist.currentIndex ?? 0);
      const entries = (hist.entries as Array<{ url?: string; title?: string }>) || [];
      this.canGoBack = currentIndex > 0;
      this.canGoForward = currentIndex >= 0 && currentIndex < entries.length - 1;

      const currentEntry = entries[currentIndex];
      if (!this.isDiagnostic && currentEntry?.url && currentEntry.url !== 'about:blank') {
        this.currentUrl = currentEntry.url;
      }

      const titleRes = await this.browser.pageClient.send('Runtime.evaluate', {
        expression: 'document.title',
        returnByValue: true,
      });
      const evalTitle = (titleRes.result as { value?: string } | undefined)?.value;
      if (evalTitle && evalTitle.trim()) {
        this.currentTitle = evalTitle.trim();
      } else if (currentEntry?.title) {
        this.currentTitle = currentEntry.title;
      }
    } catch {
      // Ignore during transitions
    }
    this.broadcastMeta();
  }

  getSnapshot(): SessionSnapshot {
    return {
      sessionId: this.id,
      url: this.currentUrl,
      title: this.currentTitle,
      loading: this.loading,
      canGoBack: this.canGoBack,
      canGoForward: this.canGoForward,
      error: this.lastError,
      environment: this.environment,
      emulation: this.emulation,
      isDiagnostic: this.isDiagnostic,
    };
  }

  subscribe(fn: StreamSubscriber): () => void {
    this.touch();
    this.subscribers.add(fn);
    // Send current metadata & last frame immediately
    fn({
      type: 'meta',
      url: this.currentUrl,
      title: this.currentTitle,
      loading: this.loading,
      canGoBack: this.canGoBack,
      canGoForward: this.canGoForward,
      error: this.lastError,
      environment: this.environment,
      emulation: this.emulation,
    });
    if (this.lastFrame) {
      fn({
        type: 'frame',
        ...this.lastFrame,
      });
    } else {
      void this.pushFreshFrame();
    }
    return () => {
      this.subscribers.delete(fn);
    };
  }

  private broadcast(event: StreamEvent) {
    for (const sub of this.subscribers) {
      try {
        sub(event);
      } catch {
        // Ignore broken subscribers
      }
    }
  }

  private broadcastMeta() {
    this.broadcast({
      type: 'meta',
      url: this.currentUrl,
      title: this.currentTitle,
      loading: this.loading,
      canGoBack: this.canGoBack,
      canGoForward: this.canGoForward,
      error: this.lastError,
      environment: this.environment,
      emulation: this.emulation,
    });
  }

  touch() {
    this.lastActivityAt = Date.now();
  }

  async applyEmulation(nextEnv: SandboxEnvironment) {
    this.touch();
    this.environment = nextEnv;
    this.emulation = buildEmulationPayload(nextEnv);
    const cdp = this.browser.pageClient;

    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: this.emulation.width,
      height: this.emulation.height,
      deviceScaleFactor: this.emulation.deviceScaleFactor,
      mobile: this.emulation.mobile,
      screenWidth: this.emulation.width,
      screenHeight: this.emulation.height,
    });

    await cdp.send('Emulation.setUserAgentOverride', {
      userAgent: this.emulation.userAgent,
      acceptLanguage: this.emulation.acceptLanguage,
      platform: this.emulation.platform,
      userAgentMetadata: this.emulation.userAgentMetadata,
    });

    await cdp.send(
      'Emulation.setTouchEmulationEnabled',
      this.emulation.hasTouch
        ? { enabled: true, maxTouchPoints: 5 }
        : { enabled: false }
    );

    await this.startScreencast();

    // If diagnostic page is active, re-render with updated emulation values
    if (this.isDiagnostic) {
      await this.loadDiagnosticPage();
    } else if (this.currentUrl && this.currentUrl !== 'about:blank') {
      await this.pushFreshFrame();
    }
    this.broadcastMeta();
  }

  async navigate(rawUrl: string): Promise<SessionSnapshot> {
    this.touch();
    const verdict = await assertSafePublicUrl(rawUrl);
    if (!verdict.ok) {
      this.lastError = verdict.reason;
      this.loading = false;
      this.broadcastMeta();
      throw new Error(verdict.reason);
    }

    this.isDiagnostic = false;
    this.lastError = null;
    this.loading = true;
    this.currentUrl = verdict.url;
    this.broadcastMeta();

    const navRes = await this.browser.pageClient.send('Page.navigate', {
      url: verdict.url,
    });

    if (typeof navRes.errorText === 'string' && navRes.errorText) {
      this.loading = false;
      this.lastError = `Navigation failed (${navRes.errorText}). The remote site may be unreachable or refused the connection.`;
      this.broadcastMeta();
      return this.getSnapshot();
    }

    // Give the page a short settle window, then push a fresh frame
    await new Promise((r) => setTimeout(r, 450));
    await this.syncNavigationState();
    await this.pushFreshFrame();
    return this.getSnapshot();
  }

  async loadDiagnosticPage(): Promise<SessionSnapshot> {
    this.touch();
    this.isDiagnostic = true;
    this.lastError = null;
    this.loading = false;
    this.currentUrl = 'chrome://sandbox-inspector';
    this.currentTitle = `Chrome ${this.environment.chromeMajor} Inspector`;

    if (!this.mainFrameId) {
      const frameTree = await this.browser.pageClient.send('Page.getFrameTree');
      const frame = (frameTree.frameTree as { frame?: { id?: string } })?.frame;
      if (frame?.id) this.mainFrameId = frame.id;
    }

    if (this.mainFrameId) {
      const html = buildDiagnosticDocumentHtml(this.environment, this.emulation);
      await this.browser.pageClient.send('Page.setDocumentContent', {
        frameId: this.mainFrameId,
        html,
      });
    }

    await new Promise((r) => setTimeout(r, 150));
    await this.pushFreshFrame();
    this.broadcastMeta();
    return this.getSnapshot();
  }

  async reload(): Promise<SessionSnapshot> {
    this.touch();
    if (this.isDiagnostic) {
      return this.loadDiagnosticPage();
    }
    this.loading = true;
    this.lastError = null;
    this.broadcastMeta();
    await this.browser.pageClient.send('Page.reload', { ignoreCache: false });
    await new Promise((r) => setTimeout(r, 350));
    await this.pushFreshFrame();
    return this.getSnapshot();
  }

  async goBack(): Promise<SessionSnapshot> {
    this.touch();
    const hist = await this.browser.pageClient.send('Page.getNavigationHistory');
    const idx = Number(hist.currentIndex ?? 0);
    const entries = (hist.entries as Array<{ id: number }>) || [];
    if (idx > 0 && entries[idx - 1]) {
      this.isDiagnostic = false;
      await this.browser.pageClient.send('Page.navigateToHistoryEntry', {
        entryId: entries[idx - 1].id,
      });
      await new Promise((r) => setTimeout(r, 350));
      await this.syncNavigationState();
      await this.pushFreshFrame();
    }
    return this.getSnapshot();
  }

  async goForward(): Promise<SessionSnapshot> {
    this.touch();
    const hist = await this.browser.pageClient.send('Page.getNavigationHistory');
    const idx = Number(hist.currentIndex ?? 0);
    const entries = (hist.entries as Array<{ id: number }>) || [];
    if (idx < entries.length - 1 && entries[idx + 1]) {
      this.isDiagnostic = false;
      await this.browser.pageClient.send('Page.navigateToHistoryEntry', {
        entryId: entries[idx + 1].id,
      });
      await new Promise((r) => setTimeout(r, 350));
      await this.syncNavigationState();
      await this.pushFreshFrame();
    }
    return this.getSnapshot();
  }

  async dispatchPointer(params: {
    kind: 'click' | 'move' | 'down' | 'up' | 'wheel';
    x: number;
    y: number;
    button?: 'left' | 'right' | 'middle';
    deltaX?: number;
    deltaY?: number;
  }) {
    this.touch();
    const x = Math.max(0, Math.min(this.emulation.width, Math.round(params.x)));
    const y = Math.max(0, Math.min(this.emulation.height, Math.round(params.y)));
    const cdp = this.browser.pageClient;

    if (params.kind === 'click') {
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x,
        y,
      });
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x,
        y,
        button: params.button || 'left',
        clickCount: 1,
      });
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x,
        y,
        button: params.button || 'left',
        clickCount: 1,
      });
      setTimeout(() => void this.pushFreshFrame(), 120);
      return;
    }

    if (params.kind === 'move') {
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x,
        y,
      });
      return;
    }

    if (params.kind === 'down') {
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x,
        y,
        button: params.button || 'left',
        clickCount: 1,
      });
      return;
    }

    if (params.kind === 'up') {
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x,
        y,
        button: params.button || 'left',
        clickCount: 1,
      });
      setTimeout(() => void this.pushFreshFrame(), 120);
      return;
    }

    if (params.kind === 'wheel') {
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseWheel',
        x,
        y,
        deltaX: Math.max(-1200, Math.min(1200, Math.round(params.deltaX || 0))),
        deltaY: Math.max(-1200, Math.min(1200, Math.round(params.deltaY || 0))),
      });
      setTimeout(() => void this.pushFreshFrame(), 90);
    }
  }

  async dispatchKey(params: {
    key: string;
    code?: string;
    text?: string;
  }) {
    this.touch();
    const cdp = this.browser.pageClient;
    const key = String(params.key || '').slice(0, 32);
    if (!key) return;

    if (key.length === 1 && !['Enter', 'Tab', 'Backspace', 'Escape'].includes(key)) {
      await cdp.send('Input.insertText', { text: key });
    } else {
      const keyCodeMap: Record<string, number> = {
        Enter: 13,
        Backspace: 8,
        Tab: 9,
        Escape: 27,
        ArrowLeft: 37,
        ArrowUp: 38,
        ArrowRight: 39,
        ArrowDown: 40,
        Delete: 46,
      };
      const windowsVirtualKeyCode = keyCodeMap[key] || 0;
      await cdp.send('Input.dispatchKeyEvent', {
        type: 'rawKeyDown',
        key,
        code: params.code || key,
        windowsVirtualKeyCode,
      });
      if (key === 'Enter') {
        await cdp.send('Input.dispatchKeyEvent', {
          type: 'char',
          text: '\r',
          key: 'Enter',
          windowsVirtualKeyCode: 13,
        });
      }
      await cdp.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key,
        code: params.code || key,
        windowsVirtualKeyCode,
      });
    }
    setTimeout(() => void this.pushFreshFrame(), 120);
  }

  async captureScreenshot(fullPage: boolean): Promise<{
    dataUrl: string;
    width: number;
    height: number;
    url: string;
    title: string;
    environment: SandboxEnvironment;
    capturedAt: string;
    fullPage: boolean;
  }> {
    this.touch();
    const cdp = this.browser.pageClient;

    let captureParams: Record<string, unknown> = {
      format: 'png',
      fromSurface: true,
    };

    let width = this.emulation.width;
    let height = this.emulation.height;

    if (fullPage) {
      try {
        const metrics = await cdp.send('Page.getLayoutMetrics');
        const contentSize = metrics.cssContentSize as
          | { width?: number; height?: number }
          | undefined;
        if (contentSize?.width && contentSize?.height) {
          width = Math.max(this.emulation.width, Math.min(2000, Math.round(contentSize.width)));
          height = Math.max(this.emulation.height, Math.min(4500, Math.round(contentSize.height)));
          captureParams = {
            format: 'png',
            fromSurface: true,
            captureBeyondViewport: true,
            clip: {
              x: 0,
              y: 0,
              width,
              height,
              scale: 1,
            },
          };
        }
      } catch {
        // Fallback to viewport capture
      }
    }

    const res = await cdp.send('Page.captureScreenshot', captureParams, 20000);
    const b64 = String(res.data || '');
    return {
      dataUrl: `data:image/png;base64,${b64}`,
      width,
      height,
      url: this.currentUrl,
      title: this.currentTitle,
      environment: { ...this.environment },
      capturedAt: new Date().toISOString(),
      fullPage,
    };
  }

  async close(reason = 'Session closed') {
    if (this.closed) return;
    this.closed = true;
    this.broadcast({ type: 'closed', reason });
    this.subscribers.clear();
    await this.browser.close();
  }
}

const MAX_SESSIONS = 4;
const SESSION_IDLE_TTL_MS = 5 * 60 * 1000;

class SandboxManager {
  private sessions = new Map<string, SandboxSession>();
  private reaperInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.reaperInterval = setInterval(() => {
      const now = Date.now();
      for (const [id, session] of this.sessions) {
        if (now - session.lastActivityAt > SESSION_IDLE_TTL_MS) {
          this.sessions.delete(id);
          void session.close('Idle timeout');
        }
      }
    }, 30_000);
    this.reaperInterval.unref?.();
  }

  async createSession(
    env: Partial<SandboxEnvironment> = {}
  ): Promise<SandboxSession> {
    // Evict oldest inactive session if at capacity
    if (this.sessions.size >= MAX_SESSIONS) {
      let oldestId: string | null = null;
      let oldestAt = Infinity;
      for (const [id, s] of this.sessions) {
        if (s.lastActivityAt < oldestAt) {
          oldestAt = s.lastActivityAt;
          oldestId = id;
        }
      }
      if (oldestId) {
        await this.destroySession(oldestId);
      }
    }

    const mergedEnv: SandboxEnvironment = {
      ...DEFAULT_ENVIRONMENT,
      ...env,
    };
    const session = await SandboxSession.create(mergedEnv);
    this.sessions.set(session.id, session);
    return session;
  }

  getSession(id: string): SandboxSession | undefined {
    const s = this.sessions.get(id);
    s?.touch();
    return s;
  }

  async destroySession(id: string): Promise<boolean> {
    const s = this.sessions.get(id);
    if (!s) return false;
    this.sessions.delete(id);
    await s.close('Closed by user');
    return true;
  }
}

const globalForSandbox = globalThis as unknown as {
  __chromeboxSandboxManager?: SandboxManager;
};

export function getSandboxManager(): SandboxManager {
  if (!globalForSandbox.__chromeboxSandboxManager) {
    globalForSandbox.__chromeboxSandboxManager = new SandboxManager();
  }
  return globalForSandbox.__chromeboxSandboxManager;
}
