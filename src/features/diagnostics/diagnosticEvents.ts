export type QualityMode = 'original' | 'fixed' | 'sharp'
type State = 'IDLE' | 'READY' | 'BLOWING' | 'RELEASING'
export type BubbleSource = 'gesture' | 'pointer' | 'keyboard'
type Rule = 'enter' | 'hold'

export interface DiagnosticEvents {
  sample: {
    intervalMs: number | null; inferenceMs: number; handCount: number; faceDetected: boolean;
    handIds: number[]; newHandIds: number[]; lostHandIds: number[]; recoveredHandIds: number[];
    faceChange: 'detected' | 'lost' | 'unchanged'; gapBeyondGrace: boolean;
  }
  circle: {
    handId: number; result: boolean | null; rule?: Rule; failures: string[];
    tipDistance?: number; gap?: number; indexPip?: number;
    maxTipDistance?: number; minGap?: number; minIndexAngle?: number; maxIndexAngle?: number;
  }
  mouth: {
    result: boolean | null; rule?: Rule; failures: string[];
    ratio?: number; pucker?: number; funnel?: number; score?: number;
    minRatio?: number; maxRatio?: number; minScore?: number;
  }
  proximity: {
    handId: number; distance: number | null; near: boolean | null;
    source: 'current' | 'cached' | 'missing'; ageMs: number | null; limit?: number; unavailable?: string;
  }
  gesture: {
    state: State; handId: number | null; filmHandId: number | null; filmReason: string;
    growthReasons: string[]; circleHeldMs: number; mouthHeldMs: number; neutralHeldMs: number;
    effectiveGrowthMs: number; releaseRemainingMs: number; rearmPending: boolean;
  }
  transition: { from: State; to: State; reason: string; handId: number | null; effectiveGrowthMs: number }
  film: { reason: string; drawn: boolean; source: 'current' | 'cached' | 'missing'; outline: 'ring' | 'narrow' | null }
  growth: {
    reason: string; effectiveGrowthMs: number; radius: number | null; bubbleId: number | null;
    appliedGrowthMs?: number;
    anchorSource: 'current' | 'cached' | 'missing';
  }
  bubble: {
    action: 'created' | 'released' | 'popped' | 'blocked'; source?: BubbleSource;
    id: number | null; radius?: number; effectiveGrowthMs?: number; appliedGrowthMs?: number; reason?: string;
  }
  appearance: {
    id: number; mode: QualityMode; radius: number; material: number; originalMaterial: number;
    focus: number; blurCssPx: number; appliedBlurPx: number | null; textureWidth: number | null; pixelRatio: number;
    displayDpr: number; canvasWidth: number; canvasHeight: number; spriteLongSidePx: number;
    path: 'sprite' | 'canvas-blur' | 'soft-sprite' | 'webgl2-procedural';
    source?: BubbleSource;
  }
  tracking: { action: 'started' | 'stopped' | 'failed' | 'stalled' | 'resumed'; gapMs?: number }
  recording: { action: 'start' | 'stop'; quality: QualityMode }
  marker: { id: number }
  quality: { mode: QualityMode }
  renderer: {
    mode: 'canvas2d' | 'webgl2'
    reason: 'active' | 'selected' | 'unavailable' | 'context-lost' | 'restored' | 'render-failed'
  }
}

export type DiagnosticEvent = {
  [K in keyof DiagnosticEvents]: { seq: number; atMs: number; type: K; data: DiagnosticEvents[K] }
}[keyof DiagnosticEvents]

export interface DiagnosticSink {
  report<K extends keyof DiagnosticEvents>(type: K, data: DiagnosticEvents[K]): void
}
