"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useReliefStore } from "./store";
import { buildHeightmap } from "./heightmap";

/**
 * R3F scene for Relief. Rebuilds the solid whenever the source image or any
 * parameter changes.
 */
export function ReliefScene() {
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
  const setTriangleCount = useReliefStore((s) => s.setTriangleCount);
  const setSubjectCoverage = useReliefStore((s) => s.setSubjectCoverage);

  const invalidate = useThree((s) => s.invalidate);
  const [geo, setGeo] = useState<THREE.BufferGeometry | null>(null);

  useEffect(() => {
    if (!imageUrl) {
      setGeo(null);
      setTriangleCount(0);
      invalidate();
      return;
    }
    let cancelled = false;

    buildHeightmap(imageUrl, {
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
    })
      .then((result) => {
        if (cancelled) return;
        const g = new THREE.BufferGeometry();
        // Copy out of the builder's subarrays: they are views onto a larger
        // buffer, and three.js keeps the reference.
        g.setAttribute(
          "position",
          new THREE.BufferAttribute(Float32Array.from(result.positions), 3)
        );
        g.setAttribute(
          "color",
          new THREE.BufferAttribute(Float32Array.from(result.colors), 3)
        );
        g.setIndex(
          new THREE.BufferAttribute(Uint32Array.from(result.indices), 1)
        );
        g.computeVertexNormals();
        setGeo((prev) => {
          prev?.dispose();
          return g;
        });
        setTriangleCount(result.triangleCount);
        setSubjectCoverage(result.subjectCoverage);
        invalidate();
      })
      .catch((err) => {
        console.error("Relief: failed to build heightmap", err);
      });

    return () => {
      cancelled = true;
    };
  }, [
    imageUrl,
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
    lightAngle,
    stretch,
    spread,
    gamma,
    maskBackground,
    backgroundThreshold,
    shots,
    lightElevation,
    setTriangleCount,
    setSubjectCoverage,
    invalidate,
  ]);

  if (!geo) return null;

  return (
    <mesh
      geometry={geo}
      castShadow
      receiveShadow
      rotation={[-Math.PI / 2, 0, 0]}
    >
      <meshStandardMaterial vertexColors roughness={0.8} metalness={0} />
    </mesh>
  );
}
