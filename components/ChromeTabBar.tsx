'use client';

import React from 'react';
import {
  Camera,
  Globe,
  Loader2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { SandboxTab } from './types';
import { getOsProfile } from '@/lib/sandbox-profiles';

interface ChromeTabBarProps {
  tabs: SandboxTab[];
  activeTabId: string;
  capturesCount: number;
  capturesOpen: boolean;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
  onToggleCaptures: () => void;
}

export default function ChromeTabBar({
  tabs,
  activeTabId,
  capturesCount,
  capturesOpen,
  onSelectTab,
  onCloseTab,
  onNewTab,
  onToggleCaptures,
}: ChromeTabBarProps) {
  return (
    <header className="flex items-end justify-between gap-2 bg-[#DDE3EA] px-2.5 pt-2 select-none shrink-0 border-b border-[#CBD2DC]/70">
      <div className="flex items-end gap-1 min-w-0 flex-1 overflow-x-auto">
        {/* Minimal ChromeBox wordmark */}
        <div className="flex items-center gap-2 px-1.5 sm:px-2.5 pb-2 mr-0.5 sm:mr-1 shrink-0">
          <span className="font-display text-[13px] font-semibold tracking-tight text-[#1F1F1F] whitespace-nowrap">
            ChromeBox
          </span>
        </div>

        {/* Chrome Tab Strip */}
        <div
          role="tablist"
          aria-label="Browser tabs"
          className="flex items-end gap-1 min-w-0"
        >
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            const os = getOsProfile(tab.environment.osId);
            const tabLabel = tab.title || 'New Tab';

            return (
              <div
                key={tab.id}
                role="presentation"
                className={`group relative flex items-center max-w-[220px] min-w-[96px] sm:min-w-[160px] rounded-t-[10px] transition-colors duration-150 ${
                  isActive
                    ? 'bg-white text-[#1F1F1F] shadow-[0_-1px_2px_rgba(0,0,0,0.04)]'
                    : 'bg-transparent text-[#444746] hover:bg-[#CFD7E2]/80'
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectTab(tab.id)}
                  title={`${tabLabel} — ${os.shortName} · Chrome ${tab.environment.chromeMajor}`}
                  className="flex items-center gap-2 pl-3 pr-1.5 py-2 text-left min-w-0 flex-1 rounded-tl-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
                >
                  {tab.loading || tab.status === 'connecting' ? (
                    <Loader2 className="w-3.5 h-3.5 text-[#1A73E8] animate-spin shrink-0" />
                  ) : tab.status === 'error' ? (
                    <ShieldAlert className="w-3.5 h-3.5 text-[#C5221F] shrink-0" />
                  ) : tab.isDiagnostic ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-[#1A73E8] shrink-0" />
                  ) : (
                    <Globe className="w-3.5 h-3.5 text-[#5F6368] shrink-0" />
                  )}
                  <span className="truncate text-[12.5px] font-medium leading-none">
                    {tabLabel}
                  </span>
                </button>

                <button
                  type="button"
                  aria-label={`Close tab ${tabLabel}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  className={`mr-1.5 p-1 rounded-full shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] ${
                    isActive
                      ? 'text-[#5F6368] hover:bg-[#F1F3F4] hover:text-[#1F1F1F]'
                      : 'text-[#5F6368] opacity-70 hover:opacity-100 hover:bg-[#BEC8D6]'
                  }`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        {/* New Tab Button */}
        <button
          type="button"
          aria-label="New sandbox tab"
          onClick={onNewTab}
          className="mb-1 ml-0.5 flex items-center justify-center w-7 h-7 rounded-full text-[#444746] hover:bg-[#CFD7E2] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8]"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Right Action: Automated Captures Drawer Toggle */}
      <div className="flex items-center pb-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleCaptures}
          aria-expanded={capturesOpen}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] ${
            capturesOpen
              ? 'bg-[#1A73E8] text-white'
              : 'text-[#3C4043] hover:bg-[#CFD7E2]'
          }`}
        >
          <Camera className="w-3.5 h-3.5 shrink-0" />
          <span>Captures</span>
          {capturesCount > 0 && (
            <span
              className={`font-mono tabular-nums text-[11px] ${
                capturesOpen ? 'text-white/90' : 'text-[#5F6368]'
              }`}
            >
              ({capturesCount})
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
