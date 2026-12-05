import { ReliefCanvas } from "@/components/ReliefCanvas";
import { ReliefPanel } from "@/relief/Panel";

export default function ReliefPage() {
  return (
    <main className="relative h-dvh w-full overflow-hidden">
      <ReliefCanvas />

      <header className="pointer-events-none absolute left-4 top-4 z-10">
        <h1 className="text-sm font-semibold tracking-tight text-white">
          Relief
        </h1>
        <p className="mt-0.5 text-xs text-white/50">
          Image → 3D relief → STL
        </p>
      </header>

      <ReliefPanel />

      <footer className="pointer-events-none absolute bottom-3 left-4 z-10 text-[10px] text-white/35">
        © 2026 subnodes.net · runs in your browser, nothing is uploaded
      </footer>
    </main>
  );
}
