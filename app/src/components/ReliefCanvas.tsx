"use client";

import { Canvas } from "@react-three/fiber";
import { Grid, OrbitControls, Environment } from "@react-three/drei";
import { useEffect, useState } from "react";
import { ReliefScene } from "@/relief/Scene";

function detectWebGL(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");
    return !!gl;
  } catch {
    return false;
  }
}

/**
 * The single R3F <Canvas> for the standalone Relief app.
 *
 * In helloWorld this was a shared canvas that modules registered into via a
 * scene slot. Relief is the only scene here, so it mounts ReliefScene directly.
 */
export function ReliefCanvas() {
  const [webglSupported, setWebglSupported] = useState<boolean | null>(null);
  const [contextLostKey, setContextLostKey] = useState(0);

  useEffect(() => {
    setWebglSupported(detectWebGL());
  }, []);

  useEffect(() => {
    function handleContextLost(event: Event) {
      event.preventDefault();
      setContextLostKey((k) => k + 1);
    }
    const canvasEl = document.querySelector("canvas");
    canvasEl?.addEventListener("webglcontextlost", handleContextLost as EventListener);
    return () => {
      canvasEl?.removeEventListener("webglcontextlost", handleContextLost as EventListener);
    };
  }, [contextLostKey]);

  if (webglSupported === null) {
    return (
      <div
        className="absolute inset-0 flex items-center justify-center bg-neutral-900"
        aria-label="Loading 3D scene"
      >
        <div className="size-10 animate-spin rounded-full border-2 border-white/20 border-t-white" />
      </div>
    );
  }

  if (!webglSupported) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-neutral-900 p-6 text-center text-white">
        <div className="max-w-sm">
          <h2 className="text-lg font-semibold">3D is not available</h2>
          <p className="mt-2 text-sm text-white/70">
            Your browser or graphics driver does not support WebGL. Relief needs
            it to show the 3D preview. Try a different browser, or enable
            hardware acceleration in your browser settings.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0" aria-label="3D scene viewport">
      <Canvas
        key={contextLostKey}
        frameloop="demand"
        camera={{ position: [1.6, 1.4, 1.6], fov: 50 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        shadows
      >
        <ambientLight intensity={0.4} />
        <directionalLight
          position={[5, 8, 5]}
          intensity={1.1}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <Environment preset="city" />

        <Grid
          args={[30, 30]}
          cellSize={0.2}
          cellThickness={0.6}
          cellColor="#9ca3af"
          sectionSize={1}
          sectionThickness={1.2}
          sectionColor="#6366f1"
          fadeDistance={20}
          fadeStrength={1.2}
          infiniteGrid
          position={[0, -0.001, 0]}
        />

        <ReliefScene />

        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.08}
          maxPolarAngle={Math.PI / 2 - 0.05}
        />
      </Canvas>
    </div>
  );
}
