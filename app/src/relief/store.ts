"use client";

import { create } from "zustand";
import type { ReliefMode, HeightMode } from "./heightmap";

export interface LitShot {
  /** Object URL for this photograph. */
  url: string;
  /** Compass direction the light came FROM, in degrees. */
  azimuth: number;
  /** Original file name, shown so shots can be told apart. */
  name: string;
}

interface ReliefStore {
  imageUrl: string | null;
  heightScale: number;
  resolution: number;
  baseThickness: number;
  invertHeight: boolean;
  mode: ReliefMode;
  /** How the image is READ as depth: brightness, carve, or shaded. */
  heightMode: HeightMode;
  /** carve: how much of the lighting gradient to divide out (0..1). */
  flattenAmount: number;
  /** carve: how dark a pixel must be before material is removed (0..1). */
  carveThreshold: number;
  /** carve: 0 = soft groove walls, 1 = near vertical. */
  carveHardness: number;
  /** shaded: direction the light comes from, in DEGREES. */
  lightAngle: number;
  /** Stretch the field so its own extremes reach the full depth range. */
  stretch: boolean;
  /** 0..1 blend toward a histogram-equalised field. Fixes a flat relief. */
  spread: number;
  /** Above 1 deepens mid heights, below 1 flattens them. 1 = off. */
  gamma: number;
  /** Drop the dark backdrop a photographed object was shot against. */
  maskBackground: boolean;
  /** Luminance below this counts as backdrop, 0..1. */
  backgroundThreshold: number;
  /** Reported after each rebuild: fraction of the frame kept as subject. */
  subjectCoverage: number;
  /** Photometric: one entry per photograph, all from one camera position. */
  shots: LitShot[];
  /** Photometric: how high the lamp was, shared by every shot, in degrees. */
  lightElevation: number;
  /** 0 = raw samples, 1 = heavily blurred height field. */
  smoothing: number;
  /** Reported by the scene after each rebuild, shown in the panel. */
  triangleCount: number;
  setImage: (url: string | null) => void;
  setHeightScale: (v: number) => void;
  setResolution: (v: number) => void;
  setBaseThickness: (v: number) => void;
  toggleInvert: () => void;
  setMode: (m: ReliefMode) => void;
  setHeightMode: (m: HeightMode) => void;
  setFlattenAmount: (v: number) => void;
  setCarveThreshold: (v: number) => void;
  setCarveHardness: (v: number) => void;
  setLightAngle: (deg: number) => void;
  toggleStretch: () => void;
  setSpread: (v: number) => void;
  setGamma: (v: number) => void;
  toggleMaskBackground: () => void;
  setBackgroundThreshold: (v: number) => void;
  setSubjectCoverage: (v: number) => void;
  setShots: (s: LitShot[]) => void;
  setShotAzimuth: (index: number, deg: number) => void;
  removeShot: (index: number) => void;
  setLightElevation: (deg: number) => void;
  setSmoothing: (v: number) => void;
  setTriangleCount: (v: number) => void;
  reset: () => void;
}

const DEFAULTS = {
  imageUrl: null as string | null,
  // The mesh is normalised to 1 unit wide, so this is a RATIO to the model's
  // width. 0.08 is a pronounced relief; 5 would be five times deeper than the
  // piece is wide, which was the old default and far outside any usable range.
  heightScale: 0.08,
  resolution: 80,
  // Also a ratio to the model's width. 0.02 is a sensible floor under a relief
  // of ~0.08; the old default of 1 made the base twelve times the relief.
  baseThickness: 0.02,
  invertHeight: false,
  mode: "smooth" as ReliefMode,
  heightMode: "brightness" as HeightMode,
  flattenAmount: 0.85,
  carveThreshold: 0.28,
  carveHardness: 0.55,
  lightAngle: 135,
  stretch: true,
  // Spread shatters a shape-from-shading field, which is already smooth and
  // continuous. It earns its keep on carve fields, which bunch. Off by default;
  // setHeightMode raises it when a bunching mode is selected.
  spread: 0,
  gamma: 1,
  maskBackground: true,
  backgroundThreshold: 0.14,
  subjectCoverage: 1,
  shots: [] as LitShot[],
  lightElevation: 35,
  smoothing: 0.25,
  triangleCount: 0,
};

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

export const MAX_RESOLUTION = { smooth: 200, pixels: 140 } as const;

/**
 * Height scale is a ratio to the model's width, which is 1 unit. Anything
 * readable as relief lives between about 0.005 and 0.5, so a linear slider
 * spends 97% of its travel on values nobody wants.
 *
 * These map a 0..1 slider position onto the value logarithmically, which gives
 * the 0.0–0.2 range half the slider instead of one hundredth of it.
 */
export const HEIGHT_MIN = 0.002;
export const HEIGHT_MAX = 4;

export function sliderToHeight(t: number): number {
  if (t <= 0) return 0;
  return HEIGHT_MIN * Math.pow(HEIGHT_MAX / HEIGHT_MIN, Math.min(1, t));
}

export function heightToSlider(h: number): number {
  if (h <= HEIGHT_MIN) return 0;
  const t = Math.log(h / HEIGHT_MIN) / Math.log(HEIGHT_MAX / HEIGHT_MIN);
  return Math.min(1, Math.max(0, t));
}

/** Show small values with enough digits to be worth adjusting. */
export function formatHeight(h: number): string {
  if (h === 0) return "0";
  if (h < 0.01) return h.toFixed(4);
  if (h < 0.1) return h.toFixed(3);
  if (h < 1) return h.toFixed(3);
  return h.toFixed(2);
}

export const useReliefStore = create<ReliefStore>((set, get) => ({
  ...DEFAULTS,
  setImage: (url) => set({ imageUrl: url }),
  setHeightScale: (v) => set({ heightScale: clamp(v, 0, HEIGHT_MAX) }),
  setResolution: (v) =>
    set({
      resolution: clamp(Math.round(v), 20, MAX_RESOLUTION[get().mode]),
    }),
  setBaseThickness: (v) => set({ baseThickness: clamp(v, 0, 1) }),
  toggleInvert: () => set((s) => ({ invertHeight: !s.invertHeight })),
  setMode: (m) =>
    set((s) => ({
      mode: m,
      // Pixel mode makes 12 triangles per sample, so its ceiling is lower.
      // Pull the current value down rather than leaving it silently invalid.
      resolution: clamp(s.resolution, 20, MAX_RESOLUTION[m]),
    })),
  setHeightMode: (m) =>
    set((st) => ({
      heightMode: m,
      // Shaded output is a smooth surface; equalising it breaks the modelled
      // forms into fragments. Carve and brightness fields bunch and want it.
      spread: m === "shaded" ? 0 : st.spread,
      // Carve and shaded produce their own contrast, so the brightness-mode
      // default smoothing would wash the chisel marks out. Only nudge it when
      // the user has not moved it themselves.
      smoothing:
        st.smoothing === DEFAULTS.smoothing && m !== "brightness"
          ? 0.08
          : st.smoothing,
    })),
  setFlattenAmount: (v) => set({ flattenAmount: clamp(v, 0, 1) }),
  setCarveThreshold: (v) => set({ carveThreshold: clamp(v, 0, 0.95) }),
  setCarveHardness: (v) => set({ carveHardness: clamp(v, 0, 1) }),
  setLightAngle: (deg) => set({ lightAngle: ((deg % 360) + 360) % 360 }),
  toggleStretch: () => set((st) => ({ stretch: !st.stretch })),
  setSpread: (v) => set({ spread: clamp(v, 0, 1) }),
  setGamma: (v) => set({ gamma: clamp(v, 0.25, 4) }),
  toggleMaskBackground: () => set((st) => ({ maskBackground: !st.maskBackground })),
  setBackgroundThreshold: (v) => set({ backgroundThreshold: clamp(v, 0, 0.6) }),
  setSubjectCoverage: (v) => set({ subjectCoverage: v }),
  setShots: (shots) => set({ shots }),
  setShotAzimuth: (index, deg) =>
    set((st) => ({
      shots: st.shots.map((sh, i) =>
        i === index ? { ...sh, azimuth: ((deg % 360) + 360) % 360 } : sh
      ),
    })),
  removeShot: (index) =>
    set((st) => {
      const gone = st.shots[index];
      if (gone) URL.revokeObjectURL(gone.url);
      const shots = st.shots.filter((_, i) => i !== index);
      return {
        shots,
        // Fall back to a single-image reading rather than silently producing
        // nothing once there are too few photographs left to solve.
        heightMode:
          shots.length < 3 && st.heightMode === "photometric"
            ? "shaded"
            : st.heightMode,
      };
    }),
  setLightElevation: (deg) => set({ lightElevation: clamp(deg, 5, 85) }),
  setSmoothing: (v) => set({ smoothing: clamp(v, 0, 1) }),
  setTriangleCount: (v) => set({ triangleCount: v }),
  reset: () =>
    set((st) => {
      for (const sh of st.shots) URL.revokeObjectURL(sh.url);
      return { ...DEFAULTS, shots: [] };
    }),
}));
