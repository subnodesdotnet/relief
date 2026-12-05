"use client";

import { useRef, useState } from "react";
import * as THREE from "three";
import {
  Upload,
  Image as ImageIcon,
  Box,
  Waves,
  Sun,
  Hammer,
  Contrast,
  Layers,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  useReliefStore,
  MAX_RESOLUTION,
  sliderToHeight,
  heightToSlider,
  formatHeight,
} from "./store";
import { buildHeightmap, estimateLightAngleFromUrl } from "./heightmap";
import type { HeightMode } from "./depth";
import { exportSTL } from "./stlExport";
import { fileToImageUrl, isSupportedImage, isTiff } from "./decodeImage";

const ACCEPTED = "image/png,image/jpeg,image/webp,image/tiff,.tif,.tiff";

/** Above this a download gets slow and slicers start to struggle. */
const HEAVY_TRIANGLES = 400_000;

const HEIGHT_MODE_HINT: Record<HeightMode, string> = {
  brightness:
    "Bright is high, dark is low. Right for a height map. Wrong for a photo of a carving, where brightness is shading, not depth.",
  carve:
    "Undo the lighting, then cut every dark mark down into a flat ground plane. For chiselled lines and sunk relief.",
  shaded:
    "Read brightness as slope, not height, and rebuild the surface from it. For modelled relief, where the form is carried by shading.",
  photometric:
    "Real geometry from several photographs of one object, lit from different sides. The only reading here that measures the surface instead of guessing at it.",
};

function ModeButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-2 rounded px-2 py-1.5 text-xs transition ${
        active
          ? "bg-white/20 font-medium text-white"
          : "text-white/60 hover:text-white"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function formatCount(n: number) {
  return n.toLocaleString("en-US");
}

export function ReliefPanel() {
  const imageUrl = useReliefStore((s) => s.imageUrl);
  const heightScale = useReliefStore((s) => s.heightScale);
  const resolution = useReliefStore((s) => s.resolution);
  const baseThickness = useReliefStore((s) => s.baseThickness);
  const invertHeight = useReliefStore((s) => s.invertHeight);
  const mode = useReliefStore((s) => s.mode);
  const smoothing = useReliefStore((s) => s.smoothing);
  const heightMode = useReliefStore((s) => s.heightMode);
  const flattenAmount = useReliefStore((s) => s.flattenAmount);
  const carveThreshold = useReliefStore((s) => s.carveThreshold);
  const carveHardness = useReliefStore((s) => s.carveHardness);
  const lightAngle = useReliefStore((s) => s.lightAngle);
  const stretch = useReliefStore((s) => s.stretch);
  const spread = useReliefStore((s) => s.spread);
  const gamma = useReliefStore((s) => s.gamma);
  const maskBackground = useReliefStore((s) => s.maskBackground);
  const backgroundThreshold = useReliefStore((s) => s.backgroundThreshold);
  const shots = useReliefStore((s) => s.shots);
  const lightElevation = useReliefStore((s) => s.lightElevation);
  const triangleCount = useReliefStore((s) => s.triangleCount);
  const setImage = useReliefStore((s) => s.setImage);
  const setHeightScale = useReliefStore((s) => s.setHeightScale);
  const setResolution = useReliefStore((s) => s.setResolution);
  const setBaseThickness = useReliefStore((s) => s.setBaseThickness);
  const toggleInvert = useReliefStore((s) => s.toggleInvert);
  const setMode = useReliefStore((s) => s.setMode);
  const setSmoothing = useReliefStore((s) => s.setSmoothing);
  const setHeightMode = useReliefStore((s) => s.setHeightMode);
  const setFlattenAmount = useReliefStore((s) => s.setFlattenAmount);
  const setCarveThreshold = useReliefStore((s) => s.setCarveThreshold);
  const setCarveHardness = useReliefStore((s) => s.setCarveHardness);
  const setLightAngle = useReliefStore((s) => s.setLightAngle);
  const toggleStretch = useReliefStore((s) => s.toggleStretch);
  const setSpread = useReliefStore((s) => s.setSpread);
  const setGamma = useReliefStore((s) => s.setGamma);
  const toggleMaskBackground = useReliefStore((s) => s.toggleMaskBackground);
  const setBackgroundThreshold = useReliefStore((s) => s.setBackgroundThreshold);
  const setShots = useReliefStore((s) => s.setShots);
  const setShotAzimuth = useReliefStore((s) => s.setShotAzimuth);
  const removeShot = useReliefStore((s) => s.removeShot);
  const setLightElevation = useReliefStore((s) => s.setLightElevation);
  const subjectCoverage = useReliefStore((s) => s.subjectCoverage);
  const reset = useReliefStore((s) => s.reset);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Several files at once means a photometric capture: one object, one camera
   * position, the lamp moved between shots. Lights are spread evenly around the
   * compass as a starting guess, in the order the files were picked.
   */
  async function handleFiles(files: FileList | null) {
    setError(null);
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    if (list.length === 1) return handleFile(list[0]);

    const bad = list.find((f) => !isSupportedImage(f));
    if (bad) {
      setError(`"${bad.name}" is not a PNG, JPEG, WebP or TIFF.`);
      return;
    }
    if (list.length < 3) {
      setError("Photometric stereo needs at least 3 photographs. Pick 3 or more, or just one for the other modes.");
      return;
    }
    setDecoding(true);
    try {
      // Sort by name so the order matches how they came off the camera, which
      // is usually also the order the lamp was moved in.
      list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      const urls = await Promise.all(list.map(fileToImageUrl));
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      setImage(urls[0]);
      setShots(
        urls.map((url, i) => ({
          url,
          azimuth: (360 / urls.length) * i,
          name: list[i].name,
        }))
      );
      setHeightMode("photometric");
    } catch (err) {
      console.error(err);
      setError("Could not read one of those images.");
    } finally {
      setDecoding(false);
    }
  }

  async function handleFile(file: File | undefined) {
    setError(null);
    if (!file) return;
    if (!isSupportedImage(file)) {
      setError("Please choose a PNG, JPEG, WebP, or TIFF image.");
      return;
    }
    setDecoding(true);
    try {
      const url = await fileToImageUrl(file);
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      setImage(url);
      // Offer a starting light direction read off this image. Done once here
      // rather than inside the rebuild loop, so it never fights a value the
      // user has set by hand.
      try {
        const rad = await estimateLightAngleFromUrl(url);
        setLightAngle((rad * 180) / Math.PI);
      } catch {
        // A failed guess is not worth bothering the user about; the default
        // angle still works and the slider is right there.
      }
    } catch (err) {
      console.error(err);
      setError(
        isTiff(file)
          ? "Could not read this TIFF. Compressed or layered TIFFs may not open."
          : "Could not read this image."
      );
    } finally {
      setDecoding(false);
    }
  }

  function handleNewUpload() {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    reset();
    if (inputRef.current) inputRef.current.value = "";
  }

  async function handleExport() {
    if (!imageUrl) return;
    setExporting(true);
    setError(null);
    try {
      const result = await buildHeightmap(imageUrl, {
        heightScale,
        resolution,
        baseThickness,
        invertHeight,
        mode,
        smoothing,
        heightMode,
        flattenAmount,
        carveThreshold,
        carveHardness,
        lightAngle: (lightAngle * Math.PI) / 180,
        stretch,
        spread,
        gamma,
        maskBackground,
        backgroundThreshold,
        shots,
        lightElevation,
      });
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.BufferAttribute(Float32Array.from(result.positions), 3)
      );
      geometry.setIndex(
        new THREE.BufferAttribute(Uint32Array.from(result.indices), 1)
      );
      geometry.computeVertexNormals();
      exportSTL(geometry, "relief.stl");
      geometry.dispose();
    } catch (err) {
      console.error(err);
      setError("Failed to export STL.");
    } finally {
      setExporting(false);
    }
  }

  const heavy = triangleCount > HEAVY_TRIANGLES;

  return (
    <div className="pointer-events-none absolute inset-0">
      {!imageUrl && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center p-4">
          <label
            htmlFor="relief-upload"
            className="flex w-full max-w-80 cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed border-white/30 bg-black/50 p-8 text-center text-white backdrop-blur-md transition hover:border-white/60 hover:bg-black/60"
          >
            <Upload className="h-8 w-8 text-white/70" />
            <div>
              <p className="text-sm font-medium">
                {decoding ? "Reading image…" : "Upload an image"}
              </p>
              <p className="mt-1 text-xs text-white/60">
                PNG, JPEG, WebP, or TIFF
              </p>
              <p className="mt-2 text-[11px] leading-snug text-white/45">
                One photo makes a relief from its brightness.
                <br />
                <b className="text-white/70">
                  Three or more of the same object, lit from different sides,
                </b>{" "}
                measure the real surface instead.
              </p>
            </div>
            <input
              id="relief-upload"
              ref={inputRef}
              type="file"
              accept={ACCEPTED}
              className="sr-only"
              multiple
              disabled={decoding}
              onChange={(e) => handleFiles(e.target.files)}
            />
            {error && (
              <p className="text-xs text-red-400" role="alert">
                {error}
              </p>
            )}
          </label>
        </div>
      )}

      {imageUrl && (
        <div className="pointer-events-auto absolute inset-x-4 bottom-4 max-h-[60dvh] overflow-y-auto rounded-lg border border-white/10 bg-black/60 p-4 text-white backdrop-blur-md sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-4 sm:max-h-[calc(100dvh-2rem)] sm:w-72">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Relief</h2>
            <Badge variant="secondary" className="text-[10px]">
              RLF-6
            </Badge>
          </div>

          <div className="mb-4 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt="Source heightmap"
              className="h-16 w-16 rounded border border-white/10 object-cover"
            />
            <div className="flex-1">
              <p className="flex items-center gap-1 text-xs text-white/80">
                <ImageIcon className="h-3 w-3" />
                Source image
              </p>
              <Button
                size="sm"
                variant="ghost"
                className="mt-1 h-7 px-2 text-xs"
                onClick={handleNewUpload}
              >
                Replace
              </Button>
            </div>
          </div>

          <div className="space-y-4">
            {/* How the image is read as depth */}
            <div className="space-y-2">
              <Label className="text-xs text-white/80">Read image as</Label>
              <div className="grid gap-1 rounded-md bg-white/5 p-1">
                <ModeButton
                  active={heightMode === "brightness"}
                  onClick={() => setHeightMode("brightness")}
                  icon={<Contrast className="h-3.5 w-3.5" />}
                  label="Brightness"
                />
                <ModeButton
                  active={heightMode === "carve"}
                  onClick={() => setHeightMode("carve")}
                  icon={<Hammer className="h-3.5 w-3.5" />}
                  label="Carve"
                />
                <ModeButton
                  active={heightMode === "shaded"}
                  onClick={() => setHeightMode("shaded")}
                  icon={<Sun className="h-3.5 w-3.5" />}
                  label="Shaded"
                />
                {shots.length >= 3 && (
                  <ModeButton
                    active={heightMode === "photometric"}
                    onClick={() => setHeightMode("photometric")}
                    icon={<Layers className="h-3.5 w-3.5" />}
                    label={`Photometric (${shots.length})`}
                  />
                )}
              </div>
              <p className="text-[10px] leading-snug text-white/45">
                {HEIGHT_MODE_HINT[heightMode]}
              </p>
            </div>

            {heightMode === "carve" && (
              <div className="space-y-4 rounded-md border border-white/10 bg-white/[0.03] p-3">
                <Control
                  id="flatten"
                  label="Flatten light"
                  value={`${Math.round(flattenAmount * 100)}%`}
                  min={0}
                  max={1}
                  step={0.01}
                  sliderValue={flattenAmount}
                  onChange={setFlattenAmount}
                  hint="Removes the lighting gradient so flat stone stays flat."
                />
                <Control
                  id="carve-threshold"
                  label="Cut threshold"
                  value={`${Math.round(carveThreshold * 100)}%`}
                  min={0}
                  max={0.95}
                  step={0.01}
                  sliderValue={carveThreshold}
                  onChange={setCarveThreshold}
                  hint="How dark before any material is removed. Raise it to stop grain carving the surface."
                />
                <Control
                  id="carve-hardness"
                  label="Edge hardness"
                  value={`${Math.round(carveHardness * 100)}%`}
                  min={0}
                  max={1}
                  step={0.01}
                  sliderValue={carveHardness}
                  onChange={setCarveHardness}
                  hint="Low = sloped groove walls. High = near vertical."
                />
              </div>
            )}

            {heightMode === "photometric" && (
              <div className="space-y-3 rounded-md border border-white/10 bg-white/[0.03] p-3">
                <p className="text-[10px] leading-snug text-white/55">
                  Set each photo to the side its light came from. Get these
                  roughly right and the surface is measured, not guessed.
                </p>
                {shots.map((sh, i) => (
                  <div key={sh.url} className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={sh.url}
                        alt={sh.name}
                        className="h-9 w-9 shrink-0 rounded border border-white/10 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[10px] text-white/60">
                          {sh.name}
                        </p>
                        <p className="text-[10px] tabular-nums text-white/80">
                          light from {Math.round(sh.azimuth)}&deg;
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeShot(i)}
                        aria-label={`Remove ${sh.name}`}
                        className="shrink-0 rounded p-1 text-white/40 transition hover:bg-white/10 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <Slider
                      min={0}
                      max={359}
                      step={1}
                      value={[sh.azimuth]}
                      onValueChange={(v) => setShotAzimuth(i, v[0])}
                      aria-label={`Light direction for ${sh.name}`}
                    />
                  </div>
                ))}
                <Control
                  id="light-elevation"
                  label="Lamp height"
                  value={`${Math.round(lightElevation)}°`}
                  min={5}
                  max={85}
                  step={1}
                  sliderValue={lightElevation}
                  onChange={setLightElevation}
                  hint="How far above the surface the lamp sat, the same for every shot. A low, raking lamp shows shallow carving best."
                />
              </div>
            )}

            {heightMode === "shaded" && (
              <div className="space-y-4 rounded-md border border-white/10 bg-white/[0.03] p-3">
                <Control
                  id="light-angle"
                  label="Light from"
                  value={`${Math.round(lightAngle)}°`}
                  min={0}
                  max={359}
                  step={1}
                  sliderValue={lightAngle}
                  onChange={setLightAngle}
                  hint="Guessed from your image. Turn it until the relief pops out instead of caving in."
                />
                <button
                  type="button"
                  onClick={() => setLightAngle(lightAngle + 180)}
                  className="w-full rounded border border-white/15 px-2 py-1.5 text-[11px] text-white/70 transition hover:bg-white/10 hover:text-white"
                >
                  Flip in / out
                </button>
              </div>
            )}

            {/* Shape mode */}
            <div className="space-y-2">
              <Label className="text-xs text-white/80">Shape</Label>
              <div className="grid grid-cols-2 gap-1 rounded-md bg-white/5 p-1">
                <button
                  type="button"
                  onClick={() => setMode("smooth")}
                  aria-pressed={mode === "smooth"}
                  className={`flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs transition ${
                    mode === "smooth"
                      ? "bg-white/20 font-medium text-white"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  <Waves className="h-3.5 w-3.5" />
                  Smooth
                </button>
                <button
                  type="button"
                  onClick={() => setMode("pixels")}
                  aria-pressed={mode === "pixels"}
                  className={`flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs transition ${
                    mode === "pixels"
                      ? "bg-white/20 font-medium text-white"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  <Box className="h-3.5 w-3.5" />
                  Pixels
                </button>
              </div>
              <p className="text-[10px] leading-snug text-white/45">
                {mode === "smooth"
                  ? "One continuous surface, flowing between samples."
                  : "Every sample is extruded as its own square column."}
              </p>
            </div>

            {/* Backdrop removal. Sits first because it changes what every
                later control is measured over: a museum photo on a black
                seamless spends a quarter of the depth range on empty space. */}
            <div className="space-y-3 rounded-md border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center justify-between">
                <Label htmlFor="mask-bg" className="text-xs text-white/80">
                  Ignore background
                </Label>
                <Switch
                  id="mask-bg"
                  checked={maskBackground}
                  onCheckedChange={toggleMaskBackground}
                />
              </div>
              <p className="-mt-1 text-[10px] leading-snug text-white/45">
                Drops the dark backdrop an object was photographed against, so
                the whole depth range goes to the object.
              </p>
              {maskBackground && (
                <>
                  <Control
                    id="bg-threshold"
                    label="Background is darker than"
                    value={`${Math.round(backgroundThreshold * 100)}%`}
                    min={0}
                    max={0.6}
                    step={0.01}
                    sliderValue={backgroundThreshold}
                    onChange={setBackgroundThreshold}
                    hint="Raise it if backdrop is still being carved. Lower it if dark parts of the object are being cut away."
                  />
                  <p className="text-[10px] text-white/50">
                    Keeping{" "}
                    <span className="tabular-nums text-white/80">
                      {Math.round(subjectCoverage * 100)}%
                    </span>{" "}
                    of the picture as object.
                  </p>
                </>
              )}
            </div>

            {/* Depth range — the scale function.
                Grouped above height scale on purpose: how much of the range
                the field USES matters more than how far the range is stretched,
                and turning up height scale on a bunched-up field just makes a
                taller version of the same flat thing. */}
            <div className="space-y-4 rounded-md border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center justify-between">
                <Label htmlFor="stretch" className="text-xs text-white/80">
                  Use full range
                </Label>
                <Switch
                  id="stretch"
                  checked={stretch}
                  onCheckedChange={toggleStretch}
                />
              </div>
              <p className="-mt-2 text-[10px] leading-snug text-white/45">
                Pushes the image&apos;s own darkest and lightest to the ends of
                the depth range.
              </p>

              <Control
                id="spread"
                label="Spread"
                value={`${Math.round(spread * 100)}%`}
                min={0}
                max={1}
                step={0.01}
                sliderValue={spread}
                onChange={setSpread}
                hint="Gives equal depth to equal numbers of pixels. This is the control for a relief that comes out too even."
              />

              <Control
                id="gamma"
                label="Depth curve"
                value={gamma.toFixed(2)}
                min={0.25}
                max={4}
                step={0.01}
                sliderValue={gamma}
                onChange={setGamma}
                hint="1 changes nothing. Above 1 cuts the mid-tones deeper. Below 1 flattens them toward the surface."
              />
            </div>

            <Control
              id="height-scale"
              label="Height scale"
              value={formatHeight(heightScale)}
              min={0}
              max={1}
              step={0.001}
              sliderValue={heightToSlider(heightScale)}
              onChange={(t) => setHeightScale(sliderToHeight(t))}
              hint={`A ratio to the model's width. ${formatHeight(
                heightScale
              )} means the relief is ${(heightScale * 100).toFixed(
                1
              )}% as deep as the piece is wide. The slider is logarithmic, so the shallow end has room.`}
            />

            <Control
              id="resolution"
              label="Resolution"
              value={String(resolution)}
              min={20}
              max={MAX_RESOLUTION[mode]}
              step={1}
              sliderValue={resolution}
              onChange={setResolution}
            />

            <Control
              id="interpolation"
              label="Interpolation"
              value={`${Math.round(smoothing * 100)}%`}
              min={0}
              max={1}
              step={0.01}
              sliderValue={smoothing}
              onChange={setSmoothing}
              hint="0% keeps every sample sharp. Higher blends neighbours together."
            />

            <Control
              id="base-thickness"
              label="Base thickness"
              value={formatHeight(baseThickness)}
              min={0}
              max={1}
              step={0.002}
              sliderValue={baseThickness}
              onChange={setBaseThickness}
              hint={
                baseThickness === 0
                  ? "At 0 the darkest areas have no material under them."
                  : "Solid material under the lowest point."
              }
            />

            <div className="flex items-center justify-between">
              <Label htmlFor="invert" className="text-xs text-white/80">
                Invert height
              </Label>
              <Switch
                id="invert"
                checked={invertHeight}
                onCheckedChange={toggleInvert}
              />
            </div>

            <div className="border-t border-white/10 pt-3">
              <div className="mb-2 flex items-center justify-between text-[10px] text-white/50">
                <span>Triangles</span>
                <span className="tabular-nums">
                  {formatCount(triangleCount)}
                </span>
              </div>
              {heavy && (
                <p className="mb-2 text-[10px] leading-snug text-amber-400/90">
                  Very heavy model. Lower the resolution if the export is slow
                  or your slicer struggles.
                </p>
              )}
              <Button
                size="sm"
                onClick={handleExport}
                disabled={exporting}
                className="w-full"
              >
                {exporting ? "Exporting…" : "Export STL"}
              </Button>
            </div>

            {error && (
              <p className="text-xs text-red-400" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Control({
  id,
  label,
  value,
  min,
  max,
  step,
  sliderValue,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  min: number;
  max: number;
  step: number;
  sliderValue: number;
  onChange: (v: number) => void;
  hint?: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label htmlFor={id} className="text-xs text-white/80">
          {label}
        </Label>
        <span className="text-xs tabular-nums text-white/60">{value}</span>
      </div>
      <Slider
        id={id}
        min={min}
        max={max}
        step={step}
        value={[sliderValue]}
        onValueChange={(v) => onChange(v[0])}
      />
      {hint && (
        <p className="text-[10px] leading-snug text-white/45">{hint}</p>
      )}
    </div>
  );
}
