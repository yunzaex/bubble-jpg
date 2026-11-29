import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { startScene } from "../engine/scene";
import { GestureTracker } from "../features/gestures/gestureTracker";

type TrackingStatus = "loading" | "ready" | "error";

export function CameraScene({
  videoRef,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
}) {
  const debugEnabled =
    import.meta.env.DEV &&
    new URLSearchParams(window.location.search).get("debug") === "true";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const debugRef = useRef<HTMLOutputElement>(null);
  const gestureRef = useRef<HTMLOutputElement>(null);
  const sceneRef = useRef<ReturnType<typeof startScene>>(null);
  const [tracking, setTracking] = useState<TrackingStatus>("loading");
  const [attempt, setAttempt] = useState(0);
  const [renderError, setRenderError] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    try {
      const debug = debugRef.current && gestureRef.current
        ? { performance: debugRef.current, gesture: gestureRef.current }
        : undefined;
      const scene = startScene(canvas, video, debug);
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
  }, [videoRef]);

  useEffect(() => {
    const scene = sceneRef.current;
    const video = videoRef.current;
    if (!scene || !video) return;
    const abort = new AbortController();
    const gestures = new GestureTracker();
    let cleanup: (() => void) | undefined;

    function fail(error: unknown) {
      console.error("Landmark tracking failed", error);
      cleanup?.();
      cleanup = undefined;
      scene?.setTracking();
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
      } catch (error) {
        if (!abort.signal.aborted) fail(error);
      }
    }

    void start();
    return () => {
      abort.abort();
      cleanup?.();
      scene.setTracking();
    };
  }, [attempt, videoRef]);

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
          sceneRef.current?.spawn(clientWidth / 2, clientHeight / 2);
        }}
      />
      {debugEnabled && (
        <div className="debug-panel">
          <output ref={debugRef} aria-live="off" aria-label="Performance and tracking" />
          <output ref={gestureRef} aria-live="off" aria-label="Gesture tracking" />
        </div>
      )}
      {renderError ? (
        <p className="scene-note" role="alert">
          The camera preview needs Canvas 2D support.
        </p>
      ) : (
        <>
          <p className="scene-note pointer-events-none">
            Click or tap to make a bubble
          </p>
          {tracking === "loading" && (
            <p className="tracking-notice" role="status">
              Loading hand and face tracking…
            </p>
          )}
          {tracking === "error" && (
            <div className="tracking-notice flex flex-wrap items-center justify-center gap-2">
              <p role="status">Hand and face tracking is unavailable.</p>
              <button
                className="underline underline-offset-3"
                onClick={() => {
                  setTracking("loading");
                  setAttempt((value) => value + 1);
                }}
              >
                Retry tracking
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
