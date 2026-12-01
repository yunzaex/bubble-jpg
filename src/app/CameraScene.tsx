import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { startScene } from "../engine/scene";
import type { RendererStatus } from "../engine/scene";
import { GestureTracker } from "../features/gestures/gestureTracker";
import type { DiagnosticSession } from "../features/diagnostics/diagnosticSession";
import { filterPresets } from "../features/filters/filterPresets";
import type { FilterId } from "../features/filters/filterPresets";
import { FilterLab } from "./FilterLab";
import { CameraControls } from "./CameraControls";
import { CameraError, CameraLoading } from "./CameraFeedback";

type TrackingStatus = "loading" | "ready" | "error";

export function CameraScene({
  videoRef,
  diagnostics,
  onStop,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  diagnostics?: DiagnosticSession;
  onStop: () => void;
}) {
  const debugEnabled = Boolean(diagnostics);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const debugRef = useRef<HTMLOutputElement>(null);
  const gestureRef = useRef<HTMLOutputElement>(null);
  const bubbleDebugRef = useRef<HTMLOutputElement>(null);
  const sceneRef = useRef<ReturnType<typeof startScene>>(null);
  const [tracking, setTracking] = useState<TrackingStatus>("loading");
  const [attempt, setAttempt] = useState(0);
  const [renderError, setRenderError] = useState(false);
  const [renderAttempt, setRenderAttempt] = useState(0);
  const [filter, setFilter] = useState<FilterId>("night-flash");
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
      const scene = startScene(canvas, video, debug, diagnostics, debug ? setRenderer : undefined);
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
  }, [videoRef, diagnostics, renderAttempt]);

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
          if (event.key !== " " && event.key !== "Enter") return;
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
        <FilterLab onChange={(settings) => {
          sceneRef.current?.setFilter(settings);
          setFilter(settings.preset);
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
      <CameraControls filter={filterPresets[filter].name} onStop={onStop} />
    </>
  );
}
