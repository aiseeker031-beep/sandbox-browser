'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  DEFAULT_ENVIRONMENT,
  SandboxEnvironment,
} from '@/lib/sandbox-profiles';
import { validateSandboxUrl } from '@/lib/url-security';
import ChromeTabBar from './ChromeTabBar';
import ChromeToolbar from './ChromeToolbar';
import SandboxViewport from './SandboxViewport';
import CapturesDrawer from './CapturesDrawer';
import CaptureLightbox from './CaptureLightbox';
import { BatchTargetConfig, CapturedScreenshot, SandboxTab } from './types';

const RECENT_URLS_KEY = 'chromebox_recent_urls_v1';
const RECENT_URLS_EVENT = 'chromebox:recent-urls';
const EMPTY_RECENT_URLS: string[] = [];
let cachedRecentRaw: string | null = null;
let cachedRecentParsed: string[] = EMPTY_RECENT_URLS;

function subscribeRecentUrls(callback: () => void) {
  const handler = () => callback();
  window.addEventListener('storage', handler);
  window.addEventListener(RECENT_URLS_EVENT, handler);
  return () => {
    window.removeEventListener('storage', handler);
    window.removeEventListener(RECENT_URLS_EVENT, handler);
  };
}

function getRecentUrlsSnapshot(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_URLS_KEY);
    if (raw === cachedRecentRaw) return cachedRecentParsed;
    cachedRecentRaw = raw;
    if (!raw) {
      cachedRecentParsed = EMPTY_RECENT_URLS;
      return cachedRecentParsed;
    }
    const parsed = JSON.parse(raw);
    cachedRecentParsed = Array.isArray(parsed)
      ? parsed.filter((u): u is string => typeof u === 'string').slice(0, 6)
      : EMPTY_RECENT_URLS;
    return cachedRecentParsed;
  } catch {
    return EMPTY_RECENT_URLS;
  }
}

function getRecentUrlsServerSnapshot(): string[] {
  return EMPTY_RECENT_URLS;
}

function createInitialTab(env: SandboxEnvironment = DEFAULT_ENVIRONMENT): SandboxTab {
  return {
    id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    sessionId: null,
    status: 'newtab',
    url: '',
    inputUrl: '',
    title: 'New Tab',
    loading: false,
    canGoBack: false,
    canGoForward: false,
    error: null,
    isDiagnostic: false,
    environment: { ...env },
    emulation: null,
    frameDataUrl: null,
    lastFrameAt: null,
  };
}

export default function ChromeSandboxApp() {
  const [tabs, setTabs] = useState<SandboxTab[]>(() => [createInitialTab()]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);
  const [fitToScreen, setFitToScreen] = useState(true);
  const [captures, setCaptures] = useState<CapturedScreenshot[]>([]);
  const [capturesOpen, setCapturesOpen] = useState(false);
  const [capturesMode, setCapturesMode] = useState<'gallery' | 'batch'>('gallery');
  const [capturingSingle, setCapturingSingle] = useState(false);
  const [previewCapture, setPreviewCapture] =
    useState<CapturedScreenshot | null>(null);
  const recentUrls = useSyncExternalStore(
    subscribeRecentUrls,
    getRecentUrlsSnapshot,
    getRecentUrlsServerSnapshot
  );

  const streamsRef = useRef<Map<string, EventSource>>(new Map());
  const tabsRef = useRef<SandboxTab[]>(tabs);

  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  // Cleanup SSE streams on unmount
  useEffect(() => {
    const streams = streamsRef.current;
    return () => {
      for (const es of streams.values()) {
        es.close();
      }
      streams.clear();
    };
  }, []);

  const recordRecentUrl = useCallback((url: string) => {
    if (!url.startsWith('http://') && !url.startsWith('https://')) return;
    try {
      const current = getRecentUrlsSnapshot();
      const next = [url, ...current.filter((u) => u !== url)].slice(0, 6);
      window.localStorage.setItem(RECENT_URLS_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(RECENT_URLS_EVENT));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const updateTab = useCallback(
    (tabId: string, updater: (t: SandboxTab) => SandboxTab) => {
      setTabs((prev) => prev.map((t) => (t.id === tabId ? updater(t) : t)));
    },
    []
  );

  const attachStream = useCallback(
    (tabId: string, sessionId: string) => {
      const existing = streamsRef.current.get(tabId);
      if (existing) {
        existing.close();
        streamsRef.current.delete(tabId);
      }

      const es = new EventSource(
        `/api/sandbox/stream?sessionId=${encodeURIComponent(sessionId)}`
      );
      streamsRef.current.set(tabId, es);

      es.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'frame' && typeof msg.data === 'string') {
            updateTab(tabId, (t) => ({
              ...t,
              status: t.status === 'error' ? 'error' : 'live',
              frameDataUrl: `data:image/jpeg;base64,${msg.data}`,
              lastFrameAt: msg.timestamp || Date.now(),
            }));
          } else if (msg.type === 'meta') {
            updateTab(tabId, (t) => ({
              ...t,
              status: msg.error ? 'error' : 'live',
              url: msg.url || t.url,
              inputUrl: msg.url && msg.url !== 'about:blank' ? msg.url : t.inputUrl,
              title: msg.title || t.title,
              loading: Boolean(msg.loading),
              canGoBack: Boolean(msg.canGoBack),
              canGoForward: Boolean(msg.canGoForward),
              error: msg.error || null,
              environment: msg.environment || t.environment,
              emulation: msg.emulation || t.emulation,
            }));
          } else if (msg.type === 'closed') {
            es.close();
            streamsRef.current.delete(tabId);
          }
        } catch {
          // Ignore malformed event
        }
      };

      es.onerror = () => {
        // Allow native EventSource reconnect unless tab closed
      };
    },
    [updateTab]
  );

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  const createFreshSession = useCallback(
    async (
      tabId: string,
      environment: SandboxEnvironment,
      diagnostic: boolean,
      normalizedUrl: string
    ) => {
      const res = await fetch('/api/sandbox/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          diagnostic,
          url: diagnostic ? undefined : normalizedUrl,
          environment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        updateTab(tabId, (t) => ({
          ...t,
          sessionId: data.session?.sessionId ?? t.sessionId,
          status: 'error',
          loading: false,
          error: data.error || 'Failed to launch sandbox session.',
        }));
        if (data.session?.sessionId) {
          attachStream(tabId, data.session.sessionId);
        }
        return;
      }

      const snap = data.session;
      if (!diagnostic && snap?.url) {
        recordRecentUrl(snap.url);
      }

      updateTab(tabId, (t) => ({
        ...t,
        sessionId: snap.sessionId,
        status: snap.error ? 'error' : 'live',
        url: snap.url,
        inputUrl: snap.url,
        title: snap.title || t.title,
        loading: Boolean(snap.loading),
        canGoBack: Boolean(snap.canGoBack),
        canGoForward: Boolean(snap.canGoForward),
        error: snap.error || null,
        isDiagnostic: Boolean(snap.isDiagnostic),
        environment: snap.environment || t.environment,
        emulation: snap.emulation || null,
      }));

      attachStream(tabId, snap.sessionId);
    },
    [attachStream, recordRecentUrl, updateTab]
  );

  const launchInTab = useCallback(
    async (
      tabId: string,
      options: { url?: string; diagnostic?: boolean }
    ) => {
      const targetTab = tabsRef.current.find((t) => t.id === tabId);
      if (!targetTab) return;

      let normalizedUrl = options.url?.trim() || '';
      const isDiag =
        Boolean(options.diagnostic) ||
        normalizedUrl === 'chrome://sandbox-inspector';

      if (!isDiag) {
        const check = validateSandboxUrl(normalizedUrl);
        if (!check.valid || !check.normalizedUrl) {
          updateTab(tabId, (t) => ({
            ...t,
            status: 'error',
            loading: false,
            inputUrl: normalizedUrl,
            title: 'Blocked',
            error: check.reason || 'Invalid or blocked URL.',
          }));
          return;
        }
        normalizedUrl = check.normalizedUrl;
      }

      updateTab(tabId, (t) => ({
        ...t,
        status: t.sessionId ? 'live' : 'connecting',
        loading: true,
        error: null,
        isDiagnostic: isDiag,
        inputUrl: isDiag ? 'chrome://sandbox-inspector' : normalizedUrl,
        title: isDiag
          ? `Chrome ${t.environment.chromeMajor} Inspector`
          : normalizedUrl.replace(/^https?:\/\//, '').split('/')[0],
      }));

      try {
        if (targetTab.sessionId) {
          const res = await fetch('/api/sandbox/action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sessionId: targetTab.sessionId,
              action: isDiag ? 'diagnostic' : 'navigate',
              url: normalizedUrl,
            }),
          });
          const data = await res.json();
          if (res.status === 404) {
            updateTab(tabId, (t) => ({ ...t, sessionId: null }));
            await createFreshSession(
              tabId,
              targetTab.environment,
              isDiag,
              normalizedUrl
            );
            return;
          }
          if (!res.ok) {
            updateTab(tabId, (t) => ({
              ...t,
              status: 'error',
              loading: false,
              error: data.error || 'Unable to navigate to this address.',
            }));
            return;
          }
          if (!isDiag) recordRecentUrl(normalizedUrl);
          if (data.session) {
            updateTab(tabId, (t) => ({
              ...t,
              status: data.session.error ? 'error' : 'live',
              url: data.session.url,
              inputUrl: data.session.url,
              title: data.session.title || t.title,
              loading: Boolean(data.session.loading),
              canGoBack: Boolean(data.session.canGoBack),
              canGoForward: Boolean(data.session.canGoForward),
              error: data.session.error || null,
              isDiagnostic: Boolean(data.session.isDiagnostic),
              emulation: data.session.emulation,
            }));
          }
        } else {
          await createFreshSession(
            tabId,
            targetTab.environment,
            isDiag,
            normalizedUrl
          );
        }
      } catch {
        updateTab(tabId, (t) => ({
          ...t,
          status: 'error',
          loading: false,
          error: 'Could not reach the sandbox server. Please try again.',
        }));
      }
    },
    [createFreshSession, recordRecentUrl, updateTab]
  );

  const handleEnvironmentChange = useCallback(
    async (nextEnv: SandboxEnvironment) => {
      const tab = tabsRef.current.find((t) => t.id === activeTabId);
      if (!tab) return;

      updateTab(tab.id, (t) => ({ ...t, environment: nextEnv }));

      if (tab.sessionId) {
        try {
          const res = await fetch('/api/sandbox/action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sessionId: tab.sessionId,
              action: 'emulate',
              environment: nextEnv,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.session) {
              updateTab(tab.id, (t) => ({
                ...t,
                environment: data.session.environment,
                emulation: data.session.emulation,
                title: data.session.title || t.title,
              }));
            }
          }
        } catch {
          // Keep optimistic UI state
        }
      }
    },
    [activeTabId, updateTab]
  );

  const handleSimpleNavAction = useCallback(
    async (action: 'back' | 'forward' | 'reload') => {
      const tab = tabsRef.current.find((t) => t.id === activeTabId);
      if (!tab?.sessionId) return;
      updateTab(tab.id, (t) => ({ ...t, loading: true, error: null }));
      try {
        const res = await fetch('/api/sandbox/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: tab.sessionId, action }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.session) {
            updateTab(tab.id, (t) => ({
              ...t,
              status: data.session.error ? 'error' : 'live',
              url: data.session.url,
              inputUrl: data.session.url,
              title: data.session.title || t.title,
              loading: Boolean(data.session.loading),
              canGoBack: Boolean(data.session.canGoBack),
              canGoForward: Boolean(data.session.canGoForward),
              error: data.session.error || null,
            }));
          }
        }
      } catch {
        updateTab(tab.id, (t) => ({ ...t, loading: false }));
      }
    },
    [activeTabId, updateTab]
  );

  const handleNewTab = useCallback(() => {
    const newTab = createInitialTab(activeTab.environment);
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
  }, [activeTab.environment]);

  const handleCloseTab = useCallback(
    (tabId: string) => {
      const closing = tabsRef.current.find((t) => t.id === tabId);
      const stream = streamsRef.current.get(tabId);
      if (stream) {
        stream.close();
        streamsRef.current.delete(tabId);
      }
      if (closing?.sessionId) {
        void fetch(
          `/api/sandbox/session?sessionId=${encodeURIComponent(closing.sessionId)}`,
          { method: 'DELETE' }
        ).catch(() => {});
      }

      setTabs((prev) => {
        if (prev.length === 1) {
          const replacement = createInitialTab(prev[0].environment);
          setActiveTabId(replacement.id);
          return [replacement];
        }
        const idx = prev.findIndex((t) => t.id === tabId);
        const remaining = prev.filter((t) => t.id !== tabId);
        if (tabId === activeTabId) {
          const nextIdx = Math.max(0, idx - 1);
          setActiveTabId(remaining[nextIdx].id);
        }
        return remaining;
      });
    },
    [activeTabId]
  );

  const handleHome = useCallback(() => {
    const tab = tabsRef.current.find((t) => t.id === activeTabId);
    if (!tab) return;
    updateTab(tab.id, (t) => ({
      ...t,
      status: 'newtab',
      title: 'New Tab',
      inputUrl: '',
      error: null,
      loading: false,
    }));
  }, [activeTabId, updateTab]);

  const handlePointerEvent = useCallback(
    (payload: {
      kind: 'click' | 'wheel';
      x: number;
      y: number;
      deltaX?: number;
      deltaY?: number;
    }) => {
      const tab = tabsRef.current.find((t) => t.id === activeTabId);
      if (!tab?.sessionId) return;
      void fetch('/api/sandbox/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: tab.sessionId,
          action: 'pointer',
          ...payload,
        }),
      }).catch(() => {});
    },
    [activeTabId]
  );

  const handleKeyEvent = useCallback(
    (payload: { key: string; code: string }) => {
      const tab = tabsRef.current.find((t) => t.id === activeTabId);
      if (!tab?.sessionId) return;
      void fetch('/api/sandbox/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: tab.sessionId,
          action: 'key',
          key: payload.key,
          code: payload.code,
        }),
      }).catch(() => {});
    },
    [activeTabId]
  );

  const handleCaptureSingle = useCallback(
    async (fullPage: boolean) => {
      const tab = tabsRef.current.find((t) => t.id === activeTabId);
      if (!tab?.sessionId) return;
      setCapturingSingle(true);
      try {
        const res = await fetch('/api/sandbox/screenshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: tab.sessionId,
            fullPage,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.capture) {
          const item: CapturedScreenshot = {
            id: `shot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            ...data.capture,
          };
          setCaptures((prev) => [item, ...prev]);
          setCapturesMode('gallery');
          setCapturesOpen(true);
        }
      } finally {
        setCapturingSingle(false);
      }
    },
    [activeTabId]
  );

  const handleRunBatchCapture = useCallback(
    async (params: {
      url: string;
      diagnostic: boolean;
      fullPage: boolean;
      targets: BatchTargetConfig[];
    }) => {
      const res = await fetch('/api/sandbox/batch-capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: params.url,
          diagnostic: params.diagnostic,
          targets: params.targets.map((t) => ({
            osId: t.osId,
            chromeMajor: t.chromeMajor,
            deviceId: t.deviceId,
            orientation: t.orientation,
            fullPage: params.fullPage,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Automated batch capture failed.');
      }
      if (Array.isArray(data.captures) && data.captures.length > 0) {
        setCaptures((prev) => [...data.captures, ...prev]);
      }
    },
    []
  );

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F1F3F4]">
      {/* Authentic Minimal Chrome Tab Strip */}
      <ChromeTabBar
        tabs={tabs}
        activeTabId={activeTab.id}
        capturesCount={captures.length}
        capturesOpen={capturesOpen}
        onSelectTab={setActiveTabId}
        onCloseTab={handleCloseTab}
        onNewTab={handleNewTab}
        onToggleCaptures={() => {
          setCapturesMode('gallery');
          setCapturesOpen((v) => !v);
        }}
      />

      {/* Chrome Navigation Toolbar + Slim OS/Version/Device Strip */}
      <ChromeToolbar
        tab={activeTab}
        fitToScreen={fitToScreen}
        capturing={capturingSingle}
        onInputUrlChange={(value) =>
          updateTab(activeTab.id, (t) => ({ ...t, inputUrl: value }))
        }
        onNavigateSubmit={(url) => void launchInTab(activeTab.id, { url })}
        onBack={() => void handleSimpleNavAction('back')}
        onForward={() => void handleSimpleNavAction('forward')}
        onReload={() => void handleSimpleNavAction('reload')}
        onHome={handleHome}
        onEnvironmentChange={(env) => void handleEnvironmentChange(env)}
        onToggleFit={() => setFitToScreen((v) => !v)}
        onCaptureViewport={() => void handleCaptureSingle(false)}
        onOpenInspector={() =>
          void launchInTab(activeTab.id, { diagnostic: true })
        }
        onOpenBatchCaptures={() => {
          setCapturesMode('batch');
          setCapturesOpen(true);
        }}
      />

      {/* Main Content Area: Viewport Stage + Slide-Over Captures Panel */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <SandboxViewport
          tab={activeTab}
          fitToScreen={fitToScreen}
          recentUrls={recentUrls}
          onLaunchUrl={(url) => void launchInTab(activeTab.id, { url })}
          onLaunchInspector={() =>
            void launchInTab(activeTab.id, { diagnostic: true })
          }
          onOpenBatchCaptures={() => {
            setCapturesMode('batch');
            setCapturesOpen(true);
          }}
          onRetry={() => {
            if (activeTab.isDiagnostic) {
              void launchInTab(activeTab.id, { diagnostic: true });
            } else {
              void launchInTab(activeTab.id, {
                url: activeTab.inputUrl || activeTab.url,
              });
            }
          }}
          onBackToNewTab={handleHome}
          onPointerEvent={handlePointerEvent}
          onKeyEvent={handleKeyEvent}
        />

        <CapturesDrawer
          open={capturesOpen}
          mode={capturesMode}
          activeUrl={activeTab.url}
          activeIsLive={activeTab.status === 'live'}
          activeIsDiagnostic={activeTab.isDiagnostic}
          capturingSingle={capturingSingle}
          captures={captures}
          onClose={() => setCapturesOpen(false)}
          onModeChange={setCapturesMode}
          onCaptureSingle={(fullPage) => void handleCaptureSingle(fullPage)}
          onRunBatchCapture={handleRunBatchCapture}
          onSelectCapture={setPreviewCapture}
          onDeleteCapture={(id) =>
            setCaptures((prev) => prev.filter((c) => c.id !== id))
          }
          onClearAllCaptures={() => setCaptures([])}
        />
      </div>

      {/* Full-Resolution Screenshot Lightbox */}
      <CaptureLightbox
        capture={previewCapture}
        onClose={() => setPreviewCapture(null)}
      />
    </div>
  );
}
