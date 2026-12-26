'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  Download,
  Expand,
  FileImage,
  Loader2,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  CHROME_VERSIONS,
  DEVICE_PROFILES,
  getDeviceProfile,
  getOsProfile,
  OS_PROFILES,
  OsId,
} from '@/lib/sandbox-profiles';
import { BatchTargetConfig, CapturedScreenshot } from './types';

interface CapturesDrawerProps {
  open: boolean;
  mode: 'gallery' | 'batch';
  activeUrl: string;
  activeIsLive: boolean;
  activeIsDiagnostic: boolean;
  capturingSingle: boolean;
  captures: CapturedScreenshot[];
  onClose: () => void;
  onModeChange: (mode: 'gallery' | 'batch') => void;
  onCaptureSingle: (fullPage: boolean) => void;
  onRunBatchCapture: (params: {
    url: string;
    diagnostic: boolean;
    fullPage: boolean;
    targets: BatchTargetConfig[];
  }) => Promise<void>;
  onSelectCapture: (capture: CapturedScreenshot) => void;
  onDeleteCapture: (id: string) => void;
  onClearAllCaptures: () => void;
}

const INITIAL_BATCH_TARGETS: BatchTargetConfig[] = [
  {
    id: 'win11-134-desktop',
    osId: 'windows-11',
    chromeMajor: 134,
    deviceId: 'desktop-hd',
    orientation: 'landscape',
    enabled: true,
  },
  {
    id: 'mac15-124-laptop',
    osId: 'macos-sequoia',
    chromeMajor: 124,
    deviceId: 'laptop-compact',
    orientation: 'landscape',
    enabled: true,
  },
  {
    id: 'android15-134-pixel',
    osId: 'android-15',
    chromeMajor: 134,
    deviceId: 'pixel-9',
    orientation: 'portrait',
    enabled: true,
  },
  {
    id: 'ios18-132-iphone',
    osId: 'ios-18',
    chromeMajor: 132,
    deviceId: 'iphone-15-pro',
    orientation: 'portrait',
    enabled: false,
  },
  {
    id: 'ubuntu24-118-desktop',
    osId: 'ubuntu-24',
    chromeMajor: 118,
    deviceId: 'desktop-hd',
    orientation: 'landscape',
    enabled: false,
  },
];

export default function CapturesDrawer({
  open,
  mode,
  activeUrl,
  activeIsLive,
  activeIsDiagnostic,
  capturingSingle,
  captures,
  onClose,
  onModeChange,
  onCaptureSingle,
  onRunBatchCapture,
  onSelectCapture,
  onDeleteCapture,
  onClearAllCaptures,
}: CapturesDrawerProps) {
  const [customBatchUrl, setCustomBatchUrl] = useState<string | null>(null);
  const [customUseDiagnostic, setCustomUseDiagnostic] = useState<boolean | null>(
    null
  );
  const [batchFullPage, setBatchFullPage] = useState(false);
  const [targets, setTargets] = useState<BatchTargetConfig[]>(
    INITIAL_BATCH_TARGETS
  );
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);

  const batchUrl =
    customBatchUrl ??
    (activeUrl && activeUrl.startsWith('http')
      ? activeUrl
      : 'https://example.com');
  const useDiagnostic = customUseDiagnostic ?? activeIsDiagnostic;

  const enabledTargets = targets.filter((t) => t.enabled);

  const toggleTarget = (id: string) => {
    setTargets((prev) =>
      prev.map((t) => (t.id === id ? { ...t, enabled: !t.enabled } : t))
    );
  };

  const updateTarget = (
    id: string,
    patch: Partial<Omit<BatchTargetConfig, 'id'>>
  ) => {
    setTargets((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...patch } : t))
    );
  };

  const addCustomTarget = () => {
    if (targets.length >= 6) return;
    setTargets((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        osId: 'windows-10',
        chromeMajor: 110,
        deviceId: 'desktop-hd',
        orientation: 'landscape',
        enabled: true,
      },
    ]);
  };

  const handleBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBatchError(null);
    if (enabledTargets.length === 0) {
      setBatchError('Select at least one environment target to capture.');
      return;
    }
    if (!useDiagnostic && !batchUrl.trim()) {
      setBatchError('Enter a target URL or capture the Sandbox Inspector.');
      return;
    }
    setBatchRunning(true);
    try {
      await onRunBatchCapture({
        url: batchUrl,
        diagnostic: useDiagnostic,
        fullPage: batchFullPage,
        targets: enabledTargets,
      });
      onModeChange('gallery');
    } catch (err) {
      setBatchError(
        err instanceof Error ? err.message : 'Batch capture failed.'
      );
    } finally {
      setBatchRunning(false);
    }
  };

  const downloadCapture = (cap: CapturedScreenshot) => {
    const os = getOsProfile(cap.environment.osId);
    const link = document.createElement('a');
    link.href = cap.dataUrl;
    const safeHost = cap.url
      .replace(/^https?:\/\//, '')
      .replace(/[^a-z0-9.-]/gi, '_')
      .slice(0, 40);
    link.download = `chromebox-${safeHost}-${os.id}-chrome${cap.environment.chromeMajor}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 40, opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          aria-label="Screenshots and automated capture panel"
          className="w-full sm:w-[420px] shrink-0 bg-white border-l border-[#E0E2E7] flex flex-col h-full overflow-hidden z-20"
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#ECEEF1] shrink-0">
            <h2 className="font-display text-[14.5px] font-semibold text-[#202124]">
              Screenshots
            </h2>
            <button
              type="button"
              aria-label="Close screenshots panel"
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mode Segmented Control */}
          <div className="px-4 py-2.5 border-b border-[#ECEEF1] shrink-0">
            <div className="grid grid-cols-2 p-1 rounded-lg bg-[#F1F3F4] gap-1">
              <button
                type="button"
                onClick={() => onModeChange('gallery')}
                className={`py-1.5 px-3 text-[12.5px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'gallery'
                    ? 'bg-white text-[#202124] shadow-xs'
                    : 'text-[#5F6368] hover:text-[#202124]'
                }`}
              >
                Gallery ({captures.length})
              </button>
              <button
                type="button"
                onClick={() => onModeChange('batch')}
                className={`py-1.5 px-3 text-[12.5px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'batch'
                    ? 'bg-white text-[#202124] shadow-xs'
                    : 'text-[#5F6368] hover:text-[#202124]'
                }`}
              >
                Automated Batch
              </button>
            </div>
          </div>

          {/* Drawer Body */}
          {mode === 'gallery' ? (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Instant Single-Capture Actions */}
              <div className="flex items-center gap-2 px-4 py-3 border-b border-[#ECEEF1] shrink-0">
                <button
                  type="button"
                  disabled={!activeIsLive || capturingSingle}
                  onClick={() => onCaptureSingle(false)}
                  className="flex-1 h-8 px-3 rounded-md bg-[#1A73E8] hover:bg-[#1557B0] disabled:opacity-40 text-white text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  {capturingSingle ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  <span>Viewport PNG</span>
                </button>
                <button
                  type="button"
                  disabled={!activeIsLive || capturingSingle}
                  onClick={() => onCaptureSingle(true)}
                  className="flex-1 h-8 px-3 rounded-md border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] disabled:opacity-40 text-[#202124] text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <FileImage className="w-3.5 h-3.5 text-[#5F6368]" />
                  <span>Full Page PNG</span>
                </button>
              </div>

              {/* Captures List */}
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
                {captures.length === 0 ? (
                  <div className="py-12 text-center">
                    <div className="w-10 h-10 rounded-full bg-[#F1F3F4] text-[#5F6368] flex items-center justify-center mx-auto mb-3">
                      <Camera className="w-5 h-5" />
                    </div>
                    <p className="text-[13.5px] font-medium text-[#202124]">
                      No screenshots captured yet
                    </p>
                    <p className="mt-1 text-[12.5px] text-[#5F6368] max-w-[260px] mx-auto">
                      Capture the active sandbox page or run an automated batch
                      across Chrome versions and operating systems.
                    </p>
                    <button
                      type="button"
                      onClick={() => onModeChange('batch')}
                      className="mt-4 h-8 px-4 rounded-full bg-[#E8F0FE] text-[#1A73E8] hover:bg-[#D2E3FC] text-[12.5px] font-medium transition-colors"
                    >
                      Configure Automated Batch
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between text-[12px] text-[#5F6368]">
                      <span>{captures.length} captured</span>
                      <button
                        type="button"
                        onClick={onClearAllCaptures}
                        className="text-[#C5221F] hover:underline"
                      >
                        Clear all
                      </button>
                    </div>

                    <div className="space-y-4">
                      {captures.map((cap) => {
                        const os = getOsProfile(cap.environment.osId);
                        const dev = getDeviceProfile(cap.environment.deviceId);
                        const timeLabel = new Date(
                          cap.capturedAt
                        ).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        });

                        return (
                          <article
                            key={cap.id}
                            className="border border-[#E0E2E7] rounded-xl overflow-hidden bg-white"
                          >
                            {cap.dataUrl ? (
                              <button
                                type="button"
                                onClick={() => onSelectCapture(cap)}
                                aria-label={`Preview screenshot of ${cap.title} on ${os.name} Chrome ${cap.environment.chromeMajor}`}
                                className="group relative block w-full bg-[#F1F3F4] aspect-[16/10] overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1A73E8]"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={cap.dataUrl}
                                  alt={`Screenshot of ${cap.title} (${os.name}, Chrome ${cap.environment.chromeMajor})`}
                                  className="w-full h-full object-cover object-top"
                                />
                                <span className="absolute right-2 bottom-2 p-1.5 rounded-md bg-[#202124]/75 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                                  <Expand className="w-3.5 h-3.5" />
                                </span>
                              </button>
                            ) : (
                              <div className="p-4 bg-[#FCE8E6] text-[12px] text-[#C5221F]">
                                {cap.error || 'Capture failed'}
                              </div>
                            )}

                            <div className="px-3 py-2.5 flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="text-[12.5px] font-medium text-[#202124] truncate">
                                  {cap.title || cap.url}
                                </div>
                                <div className="mt-0.5 text-[11.5px] text-[#5F6368] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                  <span>{os.shortName}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    Chrome {cap.environment.chromeMajor}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{dev.name}</span>
                                  {(!dev.name.includes(`${cap.width}×${cap.height}`) || cap.fullPage) && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">
                                        {cap.width}×{cap.height}
                                      </span>
                                    </>
                                  )}
                                  {cap.fullPage && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>Full Page</span>
                                    </>
                                  )}
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    {timeLabel}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-0.5 shrink-0">
                                {cap.dataUrl && (
                                  <button
                                    type="button"
                                    aria-label={`Download screenshot for ${os.shortName} Chrome ${cap.environment.chromeMajor}`}
                                    onClick={() => downloadCapture(cap)}
                                    className="p-1.5 rounded-md text-[#5F6368] hover:bg-[#F1F3F4] hover:text-[#202124] transition-colors"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  aria-label={`Delete screenshot for ${os.shortName} Chrome ${cap.environment.chromeMajor}`}
                                  onClick={() => onDeleteCapture(cap.id)}
                                  className="p-1.5 rounded-md text-[#5F6368] hover:bg-[#FCE8E6] hover:text-[#C5221F] transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : (
            /* Automated Multi-OS / Multi-Chrome-Version Batch Capture Form */
            <form
              onSubmit={handleBatchSubmit}
              className="flex-1 flex flex-col min-h-0"
            >
              <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
                <div>
                  <label
                    htmlFor="batch-target-url"
                    className="block text-[12px] font-medium text-[#3C4043] mb-1.5"
                  >
                    Target Website URL
                  </label>
                  <input
                    id="batch-target-url"
                    type="text"
                    disabled={useDiagnostic}
                    value={useDiagnostic ? 'chrome://sandbox-inspector' : batchUrl}
                    onChange={(e) => setCustomBatchUrl(e.target.value)}
                    placeholder="https://example.com"
                    spellCheck={false}
                    className="w-full h-9 px-3 rounded-lg border border-[#DADCE0] bg-white disabled:bg-[#F8F9FA] disabled:text-[#5F6368] font-mono text-[12.5px] text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                  />

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-[#3C4043]">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useDiagnostic}
                        onChange={(e) => setCustomUseDiagnostic(e.target.checked)}
                        className="rounded border-[#BDC1C6] text-[#1A73E8] focus:ring-[#1A73E8]"
                      />
                      <span>Capture Sandbox Inspector</span>
                    </label>

                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={batchFullPage}
                        onChange={(e) => setBatchFullPage(e.target.checked)}
                        className="rounded border-[#BDC1C6] text-[#1A73E8] focus:ring-[#1A73E8]"
                      />
                      <span>Full-page PNG</span>
                    </label>
                  </div>
                </div>

                {/* Environment Matrix */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[12px] font-medium text-[#3C4043]">
                      Environments ({enabledTargets.length} selected)
                    </span>
                    {targets.length < 6 && (
                      <button
                        type="button"
                        onClick={addCustomTarget}
                        className="flex items-center gap-1 text-[12px] font-medium text-[#1A73E8] hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add row</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {targets.map((target, idx) => (
                      <div
                        key={target.id}
                        className={`p-2.5 rounded-lg border transition-colors ${
                          target.enabled
                            ? 'border-[#1A73E8]/50 bg-[#F8FAFF]'
                            : 'border-[#E0E2E7] bg-white opacity-75'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-2">
                          <input
                            type="checkbox"
                            aria-label={`Include target ${idx + 1}`}
                            checked={target.enabled}
                            onChange={() => toggleTarget(target.id)}
                            className="rounded border-[#BDC1C6] text-[#1A73E8] focus:ring-[#1A73E8]"
                          />
                          <span className="text-[12px] font-medium text-[#202124]">
                            Target {idx + 1}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                          <select
                            aria-label={`Target ${idx + 1} OS`}
                            value={target.osId}
                            onChange={(e) =>
                              updateTarget(target.id, {
                                osId: e.target.value as OsId,
                              })
                            }
                            className="h-7 rounded border border-[#DADCE0] bg-white px-1.5 text-[11.5px] text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                          >
                            {OS_PROFILES.map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.shortName}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label={`Target ${idx + 1} Chrome Version`}
                            value={target.chromeMajor}
                            onChange={(e) =>
                              updateTarget(target.id, {
                                chromeMajor: Number(e.target.value),
                              })
                            }
                            className="h-7 rounded border border-[#DADCE0] bg-white px-1.5 text-[11.5px] font-mono text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                          >
                            {CHROME_VERSIONS.map((v) => (
                              <option key={v.major} value={v.major}>
                                Chrome {v.major}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label={`Target ${idx + 1} Device`}
                            value={target.deviceId}
                            onChange={(e) => {
                              const d = getDeviceProfile(e.target.value);
                              updateTarget(target.id, {
                                deviceId: d.id,
                                orientation:
                                  d.category === 'desktop'
                                    ? 'landscape'
                                    : 'portrait',
                              });
                            }}
                            className="h-7 rounded border border-[#DADCE0] bg-white px-1.5 text-[11.5px] text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                          >
                            {DEVICE_PROFILES.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {batchError && (
                  <p
                    role="alert"
                    className="text-[12.5px] text-[#C5221F] bg-[#FCE8E6] px-3 py-2 rounded-lg"
                  >
                    {batchError}
                  </p>
                )}
              </div>

              {/* Sticky Submit Footer */}
              <div className="px-4 py-3 border-t border-[#ECEEF1] bg-white shrink-0">
                <button
                  type="submit"
                  disabled={batchRunning || enabledTargets.length === 0}
                  className="w-full h-9 px-4 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] disabled:opacity-50 text-white text-[13px] font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  {batchRunning ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        Capturing {enabledTargets.length} environments...
                      </span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>
                        Run Automated Capture ({enabledTargets.length})
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
