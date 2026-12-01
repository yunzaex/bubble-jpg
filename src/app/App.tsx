import { lazy, Suspense, useRef, useState } from "react";
import { useCamera } from "../features/camera/useCamera";
import { CameraScene } from "./CameraScene";
import { LandingScreen } from "./LandingScreen";
import { LandingBubbles } from "./LandingBubbles";
import { DiagnosticPanel } from "../features/diagnostics/DiagnosticPanel";
import { DiagnosticSession } from "../features/diagnostics/diagnosticSession";

import { useSettings } from "../features/settings/useSettings";

const RendererLab = import.meta.env.DEV ? lazy(() => import("./RendererLab")) : null;

export function App() {
  const [settings, setSettings] = useSettings();
  const video = useRef<HTMLVideoElement>(null);
  const camera = useCamera(video);
  const live = camera.status === "live";
  const [diagnostics] = useState(() => import.meta.env.DEV
    && new URLSearchParams(window.location.search).get("debug") === "true"
    ? new DiagnosticSession() : undefined);

  if (RendererLab && diagnostics && new URLSearchParams(window.location.search).get("renderLab") === "true") {
    return <Suspense fallback={null}><RendererLab /></Suspense>;
  }

  return (
    <main className="camera-stage relative isolate overflow-hidden">
      <video
        ref={video}
        className="pointer-events-none absolute size-px opacity-0"
        autoPlay
        muted
        playsInline
        aria-hidden="true"
      />
      {live && <CameraScene videoRef={video} diagnostics={diagnostics} onStop={camera.stop} settings={settings} onSettingsChange={setSettings} />}
      <LandingBubbles visible={!live} />
      {!live && <LandingScreen requesting={camera.status === "requesting"} error={camera.error} onStart={camera.start} />}
      {diagnostics && (live || diagnostics.hasLog) && <DiagnosticPanel session={diagnostics} />}
    </main>
  );
}
