'use client';

import React, { useRef } from 'react';
import {
  ArrowRight,
  Camera,
  Globe,
  Loader2,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  getChromeVersion,
  getDeviceProfile,
  getOsProfile,
  mapClientPointToViewport,
  QUICK_TEST_SITES,
  resolveEffectiveDimensions,
} from '@/lib/sandbox-profiles';
import { SandboxTab } from './types';

interface SandboxViewportProps {
  tab: SandboxTab;
  fitToScreen: boolean;
  recentUrls: string[];
  onLaunchUrl: (url: string) => void;
  onLaunchInspector: () => void;
  onOpenBatchCaptures: () => void;
  onRetry: () => void;
  onBackToNewTab: () => void;
  onPointerEvent: (payload: {
    kind: 'click' | 'wheel';
    x: number;
    y: number;
    deltaX?: number;
    deltaY?: number;
  }) => void;
  onKeyEvent: (payload: { key: string; code: string }) => void;
}

export default function SandboxViewport({
  tab,
  fitToScreen,
  recentUrls,
  onLaunchUrl,
  onLaunchInspector,
  onOpenBatchCaptures,
  onRetry,
  onBackToNewTab,
  onPointerEvent,
  onKeyEvent,
}: SandboxViewportProps) {
  const [heroUrl, setHeroUrl] = React.useState('https://example.com');
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const wheelThrottleRef = useRef<number>(0);

  const os = getOsProfile(tab.environment.osId);
  const chrome = getChromeVersion(tab.environment.chromeMajor);
  const device = getDeviceProfile(tab.environment.deviceId);
  const effective = resolveEffectiveDimensions(tab.environment);

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!heroUrl.trim()) return;
    onLaunchUrl(heroUrl);
  };

  const handleSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = surfaceRef.current;
    if (!el) return;
    el.focus();
    const rect = el.getBoundingClientRect();
    const pt = mapClientPointToViewport({
      clientX: e.clientX,
      clientY: e.clientY,
      rectLeft: rect.left,
      rectTop: rect.top,
      rectWidth: rect.width,
      rectHeight: rect.height,
      viewportWidth: effective.width,
      viewportHeight: effective.height,
    });
    onPointerEvent({ kind: 'click', x: pt.x, y: pt.y });
  };

  const handleSurfaceWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const now = Date.now();
    if (now - wheelThrottleRef.current < 45) return;
    wheelThrottleRef.current = now;

    const el = surfaceRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pt = mapClientPointToViewport({
      clientX: e.clientX,
      clientY: e.clientY,
      rectLeft: rect.left,
      rectTop: rect.top,
      rectWidth: rect.width,
      rectHeight: rect.height,
      viewportWidth: effective.width,
      viewportHeight: effective.height,
    });
    onPointerEvent({
      kind: 'wheel',
      x: pt.x,
      y: pt.y,
      deltaX: e.deltaX,
      deltaY: e.deltaY,
    });
  };

  const handleSurfaceKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.metaKey || e.ctrlKey) return;
    const handledKeys = [
      'Enter',
      'Backspace',
      'Tab',
      'Escape',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Delete',
      ' ',
    ];
    if (e.key.length === 1 || handledKeys.includes(e.key)) {
      e.preventDefault();
      onKeyEvent({ key: e.key, code: e.code });
    }
  };

  // STATE 1: Clean Chrome-inspired New Tab Page
  if (tab.status === 'newtab') {
    return (
      <main className="flex-1 overflow-y-auto bg-white">
        <div className="max-w-[740px] mx-auto px-5 sm:px-8 pt-12 sm:pt-20 pb-16">
          {/* Minimal Chrome New Tab Hero */}
          <div className="text-center">
            <h1 className="font-display text-[36px] sm:text-[44px] font-semibold tracking-tight text-[#1F1F1F] leading-[1.12] [text-wrap:balance]">
              ChromeBox
            </h1>
            <p className="mt-3 text-[15px] text-[#5F6368] max-w-xl mx-auto leading-relaxed">
              Test websites safely in a live, isolated Chrome sandbox across
              browser versions, operating systems, and emulated devices.
            </p>
          </div>

          {/* Primary Launch Form (Chrome Search-Bar Style) */}
          <form
            onSubmit={handleHeroSubmit}
            className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 max-w-[640px] mx-auto"
          >
            <div className="flex items-center flex-1 h-12 rounded-full bg-[#F1F3F4] hover:bg-[#E8EAED] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1A73E8] px-4 gap-2.5 transition-colors">
              <Globe className="w-4 h-4 text-[#5F6368] shrink-0" />
              <input
                type="text"
                value={heroUrl}
                onChange={(e) => setHeroUrl(e.target.value)}
                placeholder="https://example.com"
                aria-label="Website URL to launch in sandbox"
                spellCheck={false}
                className="w-full min-w-0 bg-transparent font-mono text-[13.5px] text-[#202124] placeholder:text-[#5F6368] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="h-12 px-6 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-[14px] font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1A73E8]"
            >
              <span>Launch Sandbox</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Clean Unboxed Active Environment Summary */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[12.5px] text-[#5F6368]">
            <span>{os.name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Chrome {chrome.major} ({chrome.releaseDate})
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {device.name.includes('×')
                ? device.name
                : `${device.name} (${effective.width}×${effective.height})`}
            </span>
          </div>

          {/* Quick-Test Shortcuts */}
          <section className="mt-12" aria-label="Quick launch targets">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[13px] font-medium text-[#5F6368]">
                Quick Launch
              </h2>
              <button
                type="button"
                onClick={onOpenBatchCaptures}
                className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#1A73E8] hover:underline whitespace-nowrap shrink-0"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Automated Batch Captures</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Built-in Sandbox Environment Inspector */}
              <button
                type="button"
                onClick={onLaunchInspector}
                className="flex items-start gap-3 p-3.5 text-left rounded-xl border border-[#DADCE0] hover:border-[#1A73E8] hover:bg-[#F8FAFF] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] sm:col-span-2"
              >
                <div className="w-9 h-9 rounded-lg bg-[#E8F0FE] text-[#1A73E8] flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldCheck className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-semibold text-[#202124]">
                    Sandbox Environment Inspector
                  </div>
                  <div className="text-[12.5px] text-[#5F6368] mt-0.5">
                    Verify live emulated Chrome version, OS Client Hints,
                    viewport dimensions, touch support, and interactive clicks
                    instantly.
                  </div>
                </div>
              </button>

              {QUICK_TEST_SITES.map((site) => (
                <button
                  key={site.url}
                  type="button"
                  onClick={() => onLaunchUrl(site.url)}
                  className="flex items-start gap-3 p-3.5 text-left rounded-xl border border-[#E0E2E7] hover:border-[#BDC1C6] hover:bg-[#F8F9FA] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#F1F3F4] text-[#444746] flex items-center justify-center shrink-0 mt-0.5">
                    <Globe className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-medium text-[#202124] truncate">
                      {site.label}
                    </div>
                    <div className="text-[12px] text-[#5F6368] mt-0.5 line-clamp-2">
                      {site.description}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Recently Tested URLs */}
          {recentUrls.length > 0 && (
            <section className="mt-8 pt-6 border-t border-[#ECEEF1]">
              <h2 className="text-[12.5px] font-medium text-[#5F6368] mb-2.5">
                Recently Tested
              </h2>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {recentUrls.map((url) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => onLaunchUrl(url)}
                    className="font-mono text-[12.5px] text-[#1A73E8] hover:underline truncate max-w-[280px]"
                  >
                    {url.replace(/^https?:\/\//, '')}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
    );
  }

  // STATE 2: Blocked URL / Sandbox Error Screen (Chrome style)
  if (tab.status === 'error') {
    return (
      <main className="flex-1 overflow-y-auto bg-white flex items-center justify-center px-6 py-12">
        <div className="max-w-[520px] w-full">
          <div className="w-11 h-11 rounded-full bg-[#FCE8E6] text-[#C5221F] flex items-center justify-center mb-5">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <h1 className="font-display text-[22px] font-semibold text-[#202124] leading-snug">
            This page couldn’t be opened in the sandbox
          </h1>
          <p className="mt-2.5 text-[14px] text-[#5F6368] leading-relaxed">
            {tab.error ||
              'The requested address was blocked by sandbox isolation or could not be reached.'}
          </p>
          {tab.inputUrl && (
            <div className="mt-4 py-2 px-3 rounded-lg bg-[#F8F9FA] border border-[#E0E2E7] font-mono text-[12px] text-[#3C4043] break-all">
              {tab.inputUrl}
            </div>
          )}
          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={onRetry}
              className="h-9 px-4 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-[13px] font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Try Again</span>
            </button>
            <button
              type="button"
              onClick={onBackToNewTab}
              className="h-9 px-4 rounded-full border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-[#3C4043] text-[13px] font-medium transition-colors whitespace-nowrap"
            >
              Back to New Tab
            </button>
          </div>
        </div>
      </main>
    );
  }

  // STATE 3: Connecting / Live Streamed Chromium Viewport
  const isDeviceFramed = device.category !== 'desktop';

  return (
    <main className="flex-1 relative bg-[#E9EDF2] overflow-auto flex flex-col">
      {/* Authentic Thin Chrome Progress Bar */}
      {(tab.loading || tab.status === 'connecting') && (
        <div
          role="progressbar"
          aria-label="Loading page in sandbox"
          className="h-[2.5px] w-full bg-[#D2E3FC] overflow-hidden shrink-0"
        >
          <div className="h-full w-1/3 bg-[#1A73E8] animate-[pulse_1.2s_ease-in-out_infinite]" />
        </div>
      )}

      <div className="flex-1 flex items-center justify-center p-3 sm:p-5 min-h-0">
        {tab.status === 'connecting' && !tab.frameDataUrl ? (
          <div className="bg-white rounded-xl border border-[#DADCE0] px-8 py-10 text-center max-w-md w-full shadow-xs">
            <Loader2 className="w-7 h-7 text-[#1A73E8] animate-spin mx-auto" />
            <h2 className="mt-4 font-display text-[16px] font-semibold text-[#202124]">
              Starting isolated Chrome {chrome.major} session
            </h2>
            <p className="mt-1.5 text-[13px] text-[#5F6368]">
              Applying {os.name} profile and {device.name} ({effective.width}×
              {effective.height}) emulation.
            </p>
          </div>
        ) : (
          <div
            className={`relative overflow-hidden transition-all duration-200 ${
              isDeviceFramed
                ? 'rounded-[30px] border-[10px] border-[#202124] bg-[#202124] shadow-xl'
                : 'rounded-lg border border-[#CFD4DC] bg-white shadow-sm'
            }`}
          >
            {/* Interactive Streamed Viewport Surface */}
            <div
              ref={surfaceRef}
              tabIndex={0}
              data-testid="sandbox-stream-surface"
              aria-label={`Live Chrome ${chrome.major} viewport on ${os.name}. Click to interact or type.`}
              onClick={handleSurfaceClick}
              onWheel={handleSurfaceWheel}
              onKeyDown={handleSurfaceKeyDown}
              className={`relative overflow-hidden bg-white cursor-default outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] ${
                isDeviceFramed ? 'rounded-[20px]' : 'rounded-[7px]'
              }`}
              style={
                fitToScreen
                  ? {
                      aspectRatio: `${effective.width} / ${effective.height}`,
                      width: isDeviceFramed
                        ? `min(${effective.width}px, calc((100vh - 200px) * ${effective.width / effective.height}), calc(100vw - 64px))`
                        : `min(${effective.width}px, calc((100vh - 160px) * ${effective.width / effective.height}), calc(100vw - 48px))`,
                    }
                  : {
                      width: `${effective.width}px`,
                      height: `${effective.height}px`,
                    }
              }
            >
              {tab.frameDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={tab.frameDataUrl}
                  alt={`Live rendered view of ${tab.title || tab.url}`}
                  draggable={false}
                  className="w-full h-full object-contain select-none pointer-events-none block"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[13px] text-[#5F6368]">
                  Waiting for first stream frame...
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
