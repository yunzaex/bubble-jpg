import { useRef, useState } from "react";
import { Camera, CircleHelp, Settings2, Video, VideoOff } from "lucide-react";
import { GestureGuide } from "./GestureGuide";

export function CameraControls({
  filter, onStop, onSettings, onCapture, onRecord,
}: {
  filter: string;
  onStop: () => void;
  onSettings?: () => void;
  onCapture?: () => void;
  onRecord?: () => void;
}) {
  const [showGuide, setShowGuide] = useState(false);
  const guideButton = useRef<HTMLButtonElement>(null);
  const now = new Date();
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("/");

  function closeGuide() {
    setShowGuide(false);
    guideButton.current?.focus();
  }

  return (
    <>
      <header className="camera-top pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between">
        <h1 className="brand camera-brand pointer-events-auto">bubble.jpg</h1>
        <div className="pointer-events-auto flex gap-2">
          <button
            ref={guideButton}
            className="icon-control"
            type="button"
            aria-label="Gesture guide"
            aria-expanded={showGuide}
            aria-controls={showGuide ? "gesture-guide" : undefined}
            title="Gesture guide"
            onClick={() => showGuide ? closeGuide() : setShowGuide(true)}
          >
            <CircleHelp size={20} strokeWidth={1.65} aria-hidden="true" />
          </button>
          <button className="icon-control" type="button" onClick={onStop} aria-label="Stop camera" title="Stop camera">
            <VideoOff size={20} strokeWidth={1.65} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div className="camera-dock pointer-events-none absolute inset-x-0 bottom-0 z-10">
        <div className="camera-dock-start flex items-center gap-2">
          <button className="icon-control pointer-events-auto" type="button" aria-label="Settings" disabled={!onSettings} onClick={onSettings}>
            <Settings2 size={20} strokeWidth={1.65} aria-hidden="true" />
          </button>
          <span className="camera-filter pointer-events-auto" aria-label="Current filter">{filter}</span>
        </div>
        <div className="camera-capture pointer-events-auto">
          <button className="shutter-button" type="button" aria-label="Take a photo" disabled={!onCapture} onClick={onCapture}>
            <Camera size={24} strokeWidth={1.6} aria-hidden="true" />
          </button>
          <button className="icon-control record-button" type="button" aria-label="Record video" disabled={!onRecord} onClick={onRecord}>
            <Video size={20} strokeWidth={1.65} aria-hidden="true" />
          </button>
        </div>
        <time className="camera-timestamp pointer-events-auto" dateTime={date.replaceAll("/", "-")} aria-label={`Date preview ${date}`}>{date}</time>
      </div>
      {showGuide && <GestureGuide onClose={closeGuide} />}
    </>
  );
}
