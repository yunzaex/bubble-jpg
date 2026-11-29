import { Camera, VideoOff } from "lucide-react";
import { useRef } from "react";
import { useCamera } from "../features/camera/useCamera";
import { CameraScene } from "./CameraScene";

export function App() {
  const video = useRef<HTMLVideoElement>(null);
  const camera = useCamera(video);
  const live = camera.status === "live";
  const requesting = camera.status === "requesting";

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
      {live ? (
        <>
          <CameraScene videoRef={video} />
          <header className="camera-header pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between">
            <h1 className="brand camera-brand">bubble.jpg</h1>
            <button
              className="stop-button pointer-events-auto grid place-items-center"
              onClick={camera.stop}
              aria-label="Stop camera"
              title="Stop camera"
            >
              <VideoOff size={17} strokeWidth={1.6} aria-hidden="true" />
            </button>
          </header>
        </>
      ) : (
        <section
          className="permission-screen absolute inset-0 grid place-items-center px-6 text-center"
          aria-labelledby="brand"
        >
          <div className="flex max-w-sm flex-col items-center gap-5">
            <h1 id="brand" className="brand landing-brand">
              bubble.jpg
            </h1>
            <p className="permission-copy">
              make a circle. blow a bubble. pop it.
            </p>
            <button
              className="start-button inline-flex items-center justify-center gap-2.5"
              onClick={camera.start}
              disabled={requesting}
            >
              <Camera size={17} strokeWidth={1.6} aria-hidden="true" />
              {camera.status === "error" ? "Try again" : "Enable camera"}
            </button>
            {requesting && (
              <p className="permission-copy" role="status">
                Waiting for camera permission…
              </p>
            )}
            {camera.status === "error" && (
              <p className="permission-copy" role="alert">
                {camera.message}
              </p>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
