import {
  EmulationPayload,
  OsId,
  Orientation,
  SandboxEnvironment,
} from '@/lib/sandbox-profiles';

export type TabStatus = 'newtab' | 'connecting' | 'live' | 'error';

export interface SandboxTab {
  id: string;
  sessionId: string | null;
  status: TabStatus;
  url: string;
  inputUrl: string;
  title: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  error: string | null;
  isDiagnostic: boolean;
  environment: SandboxEnvironment;
  emulation: EmulationPayload | null;
  frameDataUrl: string | null;
  lastFrameAt: number | null;
}

export interface CapturedScreenshot {
  id: string;
  url: string;
  title: string;
  dataUrl: string;
  width: number;
  height: number;
  fullPage: boolean;
  capturedAt: string;
  environment: SandboxEnvironment;
  error?: string;
}

export interface BatchTargetConfig {
  id: string;
  osId: OsId;
  chromeMajor: number;
  deviceId: string;
  orientation: Orientation;
  enabled: boolean;
}
