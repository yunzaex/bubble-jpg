import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { startScene } from "../engine/scene";
import type { RendererStatus } from "../engine/scene";
import { GestureTracker } from "../features/gestures/gestureTracker";
import type { DiagnosticSession } from "../features/diagnostics/diagnosticSession";
import { createFilterSettings, filterPresets } from "../features/filters/filterPresets";
import type { FilterSettings } from "../features/filters/filterPresets";
import { FilterLab } from "./FilterLab";
import { CameraControls } from "./CameraControls";
import { CameraError, CameraLoading } from "./CameraFeedback";

import { serviceFilter } from "../features/settings/settings";
import type { CameraSettings } from "../features/settings/settings";
import { useCapture } from "../features/capture/useCapture";
import { SoundEffects } from "../features/camera/soundEffects";

type TrackingStatus = "loading" | "ready" | "error";

export function CameraScene({
  videoRef,
  diagnostics,
  onStop,
  settings,
  onSettingsChange,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  diagnostics?: DiagnosticSession;
  onStop: () => void;
  settings: CameraSettings;
  onSettingsChange: (settings: CameraSettings) => void;
}) {
  const debugEnabled = Boolean(diagnostics);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const capture = useCapture(canvasRef, videoRef, settings.showDateStamp);
  const [sounds] = useState(() => new SoundEffects());
  const playSound = useCallback((effect: "pop" | "photo" | "record-start" | "record-stop") => sounds.play(effect), [sounds]);
  const unlockSound = useCallback(() => sounds.unlock(), [sounds]);
  useEffect(() => { sounds.setEnabled(settings.soundEnabled); }, [settings.soundEnabled, sounds]);
  useEffect(() => () => sounds.dispose(), [sounds]);
  const recordingWasActive = useRef(false);
  useEffect(() => {
    const recording = capture.status === "recording";
    if (recording && !recordingWasActive.current) playSound("record-start");
    else if (!recording && recordingWasActive.current) playSound("record-stop");
    recordingWasActive.current = recording;
  }, [capture.status, playSound]);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const debugRef = useRef<HTMLOutputElement>(null);
  const gestureRef = useRef<HTMLOutputElement>(null);
  const bubbleDebugRef = useRef<HTMLOutputElement>(null);
  const sceneRef = useRef<ReturnType<typeof startScene>>(null);
  const [tracking, setTracking] = useState<TrackingStatus>("loading");
  const [attempt, setAttempt] = useState(0);
  const [renderError, setRenderError] = useState(false);
  const [renderAttempt, setRenderAttempt] = useState(0);
  const [lab, setLab] = useState<{ settings: FilterSettings; compare: boolean } | null>(null);
  const labSettings = lab?.settings ?? serviceFilter(settings);
  const activeFilter = lab?.compare ? createFilterSettings("original") : labSettings;
  const [renderer, setRenderer] = useState<RendererStatus>("loading");
  const preferWebGL = renderer === "webgl2" || renderer === "context-lost" || renderer === "render-failed";

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    try {
      const debug = debugRef.current && gestureRef.current && bubbleDebugRef.current && overlayRef.current
        ? { performance: debugRef.current, gesture: gestureRef.current, bubbles: bubbleDebugRef.current, layer: overlayRef.current }
        : undefined;
      const scene = startScene(canvas, video, debug, diagnostics, debug ? setRenderer : undefined, () => playSound("pop"));
      sceneRef.current = scene;
      return () => {
        scene.stop();
        sceneRef.current = null;
      };
    } catch (error) {
      console.error("Camera rendering could not start", error);
      // Canvas availability is determined by the mounted element.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRenderError(true);
    }
  }, [videoRef, diagnostics, renderAttempt, playSound]);

  // Update the running scene; settings never own camera/model/RAF lifecycles.
  useEffect(() => {
    sceneRef.current?.setFilter(activeFilter);
    sceneRef.current?.setPresentation(settings);
  }, [activeFilter, settings, renderAttempt]);

  useEffect(() => {
    const scene = sceneRef.current;
    const video = videoRef.current;
    if (!scene || !video) return;
    const abort = new AbortController();
    const gestures = new GestureTracker(diagnostics);
    let cleanup: (() => void) | undefined;

    function fail(error: unknown) {
      console.error("Landmark tracking failed", error);
      cleanup?.();
      cleanup = undefined;
      scene?.setTracking();
      diagnostics?.report("tracking", { action: "failed" });
      setTracking("error");
    }

    async function start() {
      if (!scene || !video) return;
      try {
        const { loadLandmarkers, runTracking } =
          await import("../features/tracking/landmarkers");
        const models = await loadLandmarkers(abort.signal);
        const close = () => {
          models.hand.close();
          models.face.close();
        };
        cleanup = close;
        if (abort.signal.aborted) {
          close();
          cleanup = undefined;
          return;
        }
        const stop = runTracking(video, models, (frame) => {
          const { landmarks, gesture } = gestures.update(frame);
          scene.setTracking(landmarks, gesture);
        }, fail);
        cleanup = () => {
          stop();
          close();
        };
        setTracking("ready");
        diagnostics?.report("tracking", { action: "started" });
      } catch (error) {
        if (!abort.signal.aborted) fail(error);
      }
    }

    void start();
    return () => {
      abort.abort();
      cleanup?.();
      scene.setTracking();
      diagnostics?.report("tracking", { action: "stopped" });
    };
  }, [attempt, renderAttempt, videoRef, diagnostics]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 size-full cursor-crosshair -outline-offset-4"
        role="button"
        aria-label="Make a bubble"
        tabIndex={renderError ? -1 : 0}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          sceneRef.current?.spawn(
            event.clientX - rect.left,
            event.clientY - rect.top,
          );
        }}
        onKeyDown={(event) => {
          if (event.key === " ") return;
          if (event.key !== "Enter") return;
          event.preventDefault();
          if (event.repeat) return;
          const { clientWidth, clientHeight } = event.currentTarget;
          sceneRef.current?.spawn(clientWidth / 2, clientHeight / 2, "keyboard");
        }}
      />
      {debugEnabled && (
        <>
          <canvas ref={overlayRef} data-debug-layer className="pointer-events-none absolute inset-0 size-full" aria-hidden="true" />
          <div className="debug-panel">
            <output ref={debugRef} aria-live="off" aria-label="Performance and tracking" />
            <output ref={gestureRef} aria-live="off" aria-label="Gesture tracking" />
            <output ref={bubbleDebugRef} aria-live="off" aria-label="Bubble interaction" />
          </div>
        </>
      )}
      {import.meta.env.DEV && debugEnabled && !renderError && (
        <FilterLab settings={labSettings} compare={lab?.compare ?? false} onChange={(next, compare) => {
          setLab({ settings: next, compare });
        }} />
      )}
      {import.meta.env.DEV && debugEnabled && (
        <div className="renderer-controls">
          <button
            aria-pressed={preferWebGL}
            disabled={renderError || renderer === "loading"}
            onClick={() => sceneRef.current?.setWebGLPreferred(!preferWebGL)}
          >
            {preferWebGL ? "Use Canvas 2D" : renderer === "unavailable" ? "Retry WebGL2" : "Use WebGL2"}
          </button>
          <a href="?debug=true&renderLab=true" target="_blank" rel="noreferrer">Renderer lab</a>
          <output aria-live="polite" aria-label="Bubble renderer">
            {renderer === "webgl2" ? "WebGL2 · procedural, no focus blur"
              : renderer === "loading" ? "Loading WebGL2…"
              : renderer === "unavailable" ? "WebGL2 unavailable · Canvas 2D active"
              : renderer === "context-lost" ? "WebGL2 context lost · Canvas 2D active"
              : renderer === "render-failed" ? "WebGL2 output unavailable · Canvas 2D active" : "Canvas 2D"}
          </output>
        </div>
      )}
      {renderError && <CameraError preview onRetry={() => {
        setRenderError(false);
        setRenderAttempt((value) => value + 1);
      }} />}
      {!renderError && tracking === "loading" && <CameraLoading />}
      {!renderError && tracking === "error" && <CameraError onRetry={() => {
        setTracking("loading");
        setAttempt((value) => value + 1);
      }} />}
      {capture.flash && <div className="capture-flash" aria-hidden="true" />}
      <CameraControls filter={filterPresets[activeFilter.preset].name} onStop={() => { void capture.stop().then(onStop); }}
        onCapture={() => { void capture.photo(); }} onRecord={() => { void capture.record(); }} onSound={playSound} onPopSoundUnlock={unlockSound}
        captureStatus={capture.status} photoBusy={capture.photoBusy} elapsed={capture.elapsed} message={capture.message}
        canAutoHide={tracking === "ready" && !renderError}
        settings={settings} onSettingsChange={(next) => {
          // Any explicit service settings action returns from the temporary lab preview.
          setLab(null);
          onSettingsChange(next);
        }} />
    </>
  );
}
