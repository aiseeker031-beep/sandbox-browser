'use client';

import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, X } from 'lucide-react';
import { getDeviceProfile, getOsProfile } from '@/lib/sandbox-profiles';
import { CapturedScreenshot } from './types';

interface CaptureLightboxProps {
  capture: CapturedScreenshot | null;
  onClose: () => void;
}

export default function CaptureLightbox({
  capture,
  onClose,
}: CaptureLightboxProps) {
  useEffect(() => {
    if (!capture) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [capture, onClose]);

  const handleDownload = () => {
    if (!capture) return;
    const os = getOsProfile(capture.environment.osId);
    const link = document.createElement('a');
    link.href = capture.dataUrl;
    link.download = `chromebox-${os.id}-chrome${capture.environment.chromeMajor}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <AnimatePresence>
      {capture && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          role="dialog"
          aria-modal="true"
          aria-label="Screenshot preview"
          onClick={onClose}
          className="fixed inset-0 z-50 bg-[#202124]/75 flex items-center justify-center p-4 sm:p-8"
        >
          <motion.div
            initial={{ scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[#E0E2E7] shrink-0">
              <div className="min-w-0">
                <h3 className="font-display text-[15px] font-semibold text-[#202124] truncate">
                  {capture.title || capture.url}
                </h3>
                <p className="text-[12px] text-[#5F6368] mt-0.5 flex flex-wrap items-center gap-x-1.5">
                  <span>{getOsProfile(capture.environment.osId).name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Chrome {capture.environment.chromeMajor}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {getDeviceProfile(capture.environment.deviceId).name}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {capture.width}×{capture.height}
                  </span>
                  {capture.fullPage && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Full Page</span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="h-8 px-3.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-[12.5px] font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PNG</span>
                </button>
                <button
                  type="button"
                  aria-label="Close preview"
                  onClick={onClose}
                  className="w-8 h-8 flex items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Image Preview */}
            <div className="flex-1 overflow-auto bg-[#EEF1F5] p-5 flex items-start justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={capture.dataUrl}
                alt={`Full screenshot of ${capture.title}`}
                className="max-w-full h-auto rounded-lg border border-[#DADCE0] bg-white shadow-sm"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
