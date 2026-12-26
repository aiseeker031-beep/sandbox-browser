'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ChevronDown,
  ChevronUp,
  Home,
  Lock,
  Maximize2,
  Minimize2,
  RotateCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
} from 'lucide-react';
import {
  CHROME_VERSIONS,
  DEVICE_PROFILES,
  getDeviceProfile,
  getOsProfile,
  OS_PROFILES,
  OsId,
  resolveEffectiveDimensions,
  SandboxEnvironment,
} from '@/lib/sandbox-profiles';
import { SandboxTab } from './types';

interface ChromeToolbarProps {
  tab: SandboxTab;
  fitToScreen: boolean;
  capturing: boolean;
  onInputUrlChange: (value: string) => void;
  onNavigateSubmit: (url: string) => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onHome: () => void;
  onEnvironmentChange: (nextEnv: SandboxEnvironment) => void;
  onToggleFit: () => void;
  onCaptureViewport: () => void;
  onOpenInspector: () => void;
  onOpenBatchCaptures: () => void;
}

export default function ChromeToolbar({
  tab,
  fitToScreen,
  capturing,
  onInputUrlChange,
  onNavigateSubmit,
  onBack,
  onForward,
  onReload,
  onHome,
  onEnvironmentChange,
  onToggleFit,
  onCaptureViewport,
  onOpenInspector,
  onOpenBatchCaptures,
}: ChromeToolbarProps) {
  const [mobileEnvOpen, setMobileEnvOpen] = useState(false);

  const activeDevice = getDeviceProfile(tab.environment.deviceId);
  const activeOs = getOsProfile(tab.environment.osId);
  const effective = resolveEffectiveDimensions(tab.environment);

  const handleOsChange = (osId: OsId) => {
    const nextOs = getOsProfile(osId);
    let nextDevice = activeDevice;
    // Automatically align desktop vs mobile preset when switching OS family if mismatched
    if (nextOs.isMobileOs && activeDevice.category === 'desktop') {
      nextDevice =
        DEVICE_PROFILES.find((d) => d.recommendedOs === osId) ??
        DEVICE_PROFILES[4];
    } else if (!nextOs.isMobileOs && activeDevice.category !== 'desktop') {
      nextDevice = DEVICE_PROFILES[0];
    }

    onEnvironmentChange({
      ...tab.environment,
      osId,
      deviceId: nextDevice.id,
      width: nextDevice.width,
      height: nextDevice.height,
      orientation: nextDevice.category === 'desktop' ? 'landscape' : 'portrait',
      deviceScaleFactor: nextDevice.deviceScaleFactor,
    });
  };

  const handleChromeChange = (major: number) => {
    onEnvironmentChange({
      ...tab.environment,
      chromeMajor: major,
    });
  };

  const handleDeviceChange = (deviceId: string) => {
    const nextDevice = getDeviceProfile(deviceId);
    const shouldSwitchOs =
      (nextDevice.mobile && !activeOs.isMobileOs) ||
      (!nextDevice.mobile && activeOs.isMobileOs);

    onEnvironmentChange({
      ...tab.environment,
      osId: shouldSwitchOs ? nextDevice.recommendedOs : tab.environment.osId,
      deviceId: nextDevice.id,
      width: nextDevice.width,
      height: nextDevice.height,
      orientation: nextDevice.category === 'desktop' ? 'landscape' : 'portrait',
      deviceScaleFactor: nextDevice.deviceScaleFactor,
    });
  };

  const handleRotate = () => {
    onEnvironmentChange({
      ...tab.environment,
      orientation:
        tab.environment.orientation === 'portrait' ? 'landscape' : 'portrait',
    });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigateSubmit(tab.inputUrl);
  };

  const isHttps = tab.url.startsWith('https://');
  const isLive = tab.status === 'live';

  return (
    <div className="bg-white shrink-0 border-b border-[#E0E2E7]">
      {/* Row 1: Primary Chrome Navigation & Omnibox */}
      <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5">
        {/* Back / Forward / Reload / Home */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            aria-label="Back"
            disabled={!tab.canGoBack}
            onClick={onBack}
            className="w-8 h-8 flex items-center justify-center rounded-full text-[#444746] hover:bg-[#F1F3F4] disabled:opacity-35 disabled:hover:bg-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Forward"
            disabled={!tab.canGoForward}
            onClick={onForward}
            className="hidden sm:flex w-8 h-8 items-center justify-center rounded-full text-[#444746] hover:bg-[#F1F3F4] disabled:opacity-35 disabled:hover:bg-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Reload page"
            disabled={!tab.sessionId}
            onClick={onReload}
            className="w-8 h-8 flex items-center justify-center rounded-full text-[#444746] hover:bg-[#F1F3F4] disabled:opacity-35 disabled:hover:bg-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
          >
            <RotateCw
              className={`w-3.5 h-3.5 ${tab.loading ? 'animate-spin text-[#1A73E8]' : ''}`}
            />
          </button>
          <button
            type="button"
            aria-label="New Tab Home"
            onClick={onHome}
            className="hidden sm:flex w-8 h-8 items-center justify-center rounded-full text-[#444746] hover:bg-[#F1F3F4] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>

        {/* Chrome Omnibox */}
        <form
          onSubmit={handleFormSubmit}
          className="flex items-center flex-1 min-w-0 h-9 rounded-full bg-[#F1F3F4] hover:bg-[#E8EAED] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1A73E8] focus-within:hover:bg-white px-3 gap-2 transition-colors"
        >
          <span className="shrink-0 text-[#5F6368]" aria-hidden="true">
            {tab.status === 'error' ? (
              <ShieldAlert className="w-3.5 h-3.5 text-[#C5221F]" />
            ) : tab.isDiagnostic ? (
              <ShieldCheck className="w-3.5 h-3.5 text-[#1A73E8]" />
            ) : isHttps ? (
              <Lock className="w-3.5 h-3.5 text-[#137333]" />
            ) : (
              <Search className="w-3.5 h-3.5" />
            )}
          </span>
          <input
            type="text"
            value={tab.inputUrl}
            onChange={(e) => onInputUrlChange(e.target.value)}
            placeholder="Enter a website URL to test in Chrome sandbox (e.g. example.com)"
            aria-label="Address and URL bar"
            spellCheck={false}
            autoComplete="off"
            className="w-full min-w-0 bg-transparent text-[13px] font-mono text-[#202124] placeholder:font-sans placeholder:text-[#5F6368] focus:outline-none"
          />
          <button
            type="submit"
            className="px-2.5 py-1 rounded-full text-[12px] font-medium bg-[#1A73E8] text-white hover:bg-[#1557B0] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
          >
            Go
          </button>
        </form>

        {/* Primary Capture & Mobile Env Toggle */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onCaptureViewport}
            disabled={!isLive || capturing}
            title="Capture screenshot of active sandbox viewport"
            className="flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-full text-[12.5px] font-medium text-[#202124] hover:bg-[#F1F3F4] disabled:opacity-40 disabled:hover:bg-transparent transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
          >
            <Camera className="w-4 h-4 text-[#444746] shrink-0" />
            <span className="hidden md:inline">
              {capturing ? 'Capturing...' : 'Screenshot'}
            </span>
          </button>

          <button
            type="button"
            aria-label="Toggle environment controls"
            aria-expanded={mobileEnvOpen}
            onClick={() => setMobileEnvOpen((v) => !v)}
            className="lg:hidden flex items-center gap-1 h-8 px-2 rounded-full text-[12px] font-medium text-[#444746] hover:bg-[#F1F3F4] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {mobileEnvOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Row 2: Slim Chrome Environment & Device Emulation Strip */}
      <div
        className={`${
          mobileEnvOpen ? 'flex' : 'hidden lg:flex'
        } flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-1.5 bg-[#F8F9FA] border-t border-[#ECEEF1] text-[12px]`}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {/* OS Selector */}
          <label className="flex items-center gap-1.5 text-[#5F6368]">
            <span className="font-medium whitespace-nowrap">OS</span>
            <select
              aria-label="Operating System"
              value={tab.environment.osId}
              onChange={(e) => handleOsChange(e.target.value as OsId)}
              className="h-7 rounded-md border border-[#DADCE0] bg-white px-2 text-[12px] font-medium text-[#202124] hover:border-[#BDC1C6] focus:border-[#1A73E8] focus:outline-none"
            >
              {OS_PROFILES.map((os) => (
                <option key={os.id} value={os.id}>
                  {os.name}
                </option>
              ))}
            </select>
          </label>

          {/* Chrome Version Selector */}
          <label className="flex items-center gap-1.5 text-[#5F6368]">
            <span className="font-medium whitespace-nowrap">Chrome</span>
            <select
              aria-label="Chrome Version"
              value={tab.environment.chromeMajor}
              onChange={(e) => handleChromeChange(Number(e.target.value))}
              className="h-7 rounded-md border border-[#DADCE0] bg-white px-2 text-[12px] font-medium text-[#202124] font-mono tabular-nums hover:border-[#BDC1C6] focus:border-[#1A73E8] focus:outline-none"
            >
              {CHROME_VERSIONS.map((v) => (
                <option key={v.major} value={v.major}>
                  Chrome {v.major} ({v.channel})
                </option>
              ))}
            </select>
          </label>

          {/* Device Emulation Selector */}
          <label className="flex items-center gap-1.5 text-[#5F6368]">
            <span className="font-medium whitespace-nowrap">Device</span>
            <select
              aria-label="Device Emulation"
              value={tab.environment.deviceId}
              onChange={(e) => handleDeviceChange(e.target.value)}
              className="h-7 rounded-md border border-[#DADCE0] bg-white px-2 text-[12px] font-medium text-[#202124] hover:border-[#BDC1C6] focus:border-[#1A73E8] focus:outline-none"
            >
              {DEVICE_PROFILES.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>

          {/* Viewport Readout & Orientation Toggle */}
          <div className="flex items-center gap-2 text-[#5F6368]">
            <span className="font-mono tabular-nums text-[11.5px] whitespace-nowrap">
              {effective.width} × {effective.height} ·{' '}
              {tab.environment.deviceScaleFactor}x
            </span>

            {activeDevice.category !== 'desktop' && (
              <button
                type="button"
                onClick={handleRotate}
                aria-label="Rotate device orientation"
                title={`Switch to ${tab.environment.orientation === 'portrait' ? 'landscape' : 'portrait'}`}
                className="flex items-center gap-1 h-7 px-2 rounded-md border border-[#DADCE0] bg-white text-[#3C4043] hover:bg-[#F1F3F4] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
              >
                <Smartphone
                  className={`w-3.5 h-3.5 transition-transform ${
                    tab.environment.orientation === 'landscape' ? 'rotate-90' : ''
                  }`}
                />
                <span>
                  {tab.environment.orientation === 'portrait'
                    ? 'Portrait'
                    : 'Landscape'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Right Utilities: Inspector, Batch Capture, Fit Toggle */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenInspector}
            className="h-7 px-2.5 rounded-md text-[12px] font-medium text-[#1A73E8] hover:bg-[#E8F0FE] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
          >
            Inspect Environment
          </button>

          <span className="text-[#DADCE0]" aria-hidden="true">
            |
          </span>

          <button
            type="button"
            onClick={onOpenBatchCaptures}
            className="h-7 px-2.5 rounded-md text-[12px] font-medium text-[#3C4043] hover:bg-[#E8EAED] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
          >
            Batch Capture
          </button>

          {isLive && (
            <>
              <span className="text-[#DADCE0]" aria-hidden="true">
                |
              </span>
              <button
                type="button"
                onClick={onToggleFit}
                aria-label={fitToScreen ? 'Switch to 100% scale' : 'Fit viewport to window'}
                className="flex items-center gap-1 h-7 px-2 rounded-md text-[12px] font-medium text-[#5F6368] hover:bg-[#E8EAED] hover:text-[#202124] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
              >
                {fitToScreen ? (
                  <>
                    <Maximize2 className="w-3 h-3" />
                    <span>Fit</span>
                  </>
                ) : (
                  <>
                    <Minimize2 className="w-3 h-3" />
                    <span>100%</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
