import { LoaderCircle } from "lucide-react";

export function CameraLoading() {
  return (
    <div className="camera-loading absolute inset-0 z-[5] grid place-items-center pointer-events-none" role="status">
      <div className="camera-feedback">
        <LoaderCircle size={24} strokeWidth={1.6} className="camera-spinner mx-auto" aria-hidden="true" />
        <h2>getting things ready...</h2>
        <p>Preparing gesture detection.</p>
      </div>
    </div>
  );
}

export function CameraError({ preview, onRetry }: { preview?: boolean; onRetry: () => void }) {
  return (
    <div className={preview ? "camera-error camera-error-center" : "camera-error camera-error-notice"}>
      <div className="camera-feedback">
        <div role="alert">
          <h2>something didn't load</h2>
          <p>{preview ? "The camera preview couldn't start." : "Hand and face tracking is unavailable."}</p>
        </div>
        <button className="start-button" type="button" onClick={onRetry}>
          {preview ? "Retry preview" : "Retry tracking"}
        </button>
      </div>
    </div>
  );
}
