export type TemplateId =
  | "wholesale-warehouse"
  | "sunny-beach"
  | "cozy-home"
  | "chic-cafe"
  | "pro-studio";

export type SafeZoneMode = "organic" | "ad";

export interface PageChannelProfile {
  id: string;
  name: string;
  hashtags: string;
  tone: string;
  safeMode: SafeZoneMode;
  defaultTemplateId: TemplateId;
}

export interface SavedModelAsset {
  id: string;
  name: string;
  mimeType: string;
  blob: Blob;
  createdAt: number;
}

export interface SceneTemplate {
  id: TemplateId;
  name: string;
  englishName: string;
  badge: string;
  description: string;
  bgColors: [string, string, string];
  accentColor: string;
  subtitleColor: string;
  motionStyle: "jump-cut" | "golden-glow" | "cozy-pop" | "slow-push" | "rapid-zoom";
  kraftSigns?: boolean;
  sampleLines: [string, string];
}

export interface EdlSegment {
  id: string;
  start: number;
  end: number;
  text: string;
  lines: string[];
  zoomScale: 1.0 | 1.08;
  showProductPopup: boolean;
}

export interface VideoAnalysisEDL {
  mode: "webaudio-offline" | "script-auto";
  originalDurationSec: number;
  trimmedDurationSec: number;
  removedSilenceSec: number;
  segments: EdlSegment[];
  seoCaption: string;
}

export interface BatchRenderOutput {
  templateId: TemplateId;
  templateName: string;
  blob: Blob;
  url: string;
  filename: string;
  durationSec: number;
}

export interface RenderProgress {
  stage: 1 | 2 | 3 | 4;
  percent: number;
  label: string;
}
