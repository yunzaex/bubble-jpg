import { useRef, useState } from "react";
import { Camera, CircleHelp, Settings2, Square, Video, VideoOff } from "lucide-react";
import type { CaptureStatus } from "../features/capture/useCapture";
import { SettingsPanel } from "./SettingsPanel";
import type { CameraSettings } from "../features/settings/settings";
import { GestureGuide } from "./GestureGuide";

export function CameraControls({
  filter, settings, onSettingsChange, onStop, onCapture, onRecord, captureStatus, photoBusy, elapsed, message,
}: {
  filter: string;
  onStop: () => void;
  settings: CameraSettings;
  onSettingsChange: (settings: CameraSettings) => void;
  onCapture: () => void;
  onRecord: () => void;
  captureStatus: CaptureStatus;
  photoBusy: boolean;
  elapsed: number;
  message: string;
}) {
  const [showGuide, setShowGuide] = useState(false);
  const guideButton = useRef<HTMLButtonElement>(null);
  const [showSettings, setShowSettings] = useState(false);
  const settingsButton = useRef<HTMLButtonElement>(null);

  function closeSettings() {
    setShowSettings(false);
    settingsButton.current?.focus();
  }

  function closeGuide() {
    setShowGuide(false);
    guideButton.current?.focus();
  }

  return (
    <>
      {captureStatus === 'recording' && <div className="recording-indicator" aria-label="Recording"><span aria-hidden="true">●</span> REC {String(Math.floor(elapsed / 60)).padStart(2, '0')}:{String(elapsed % 60).padStart(2, '0')}</div>}
      <div className="capture-message" role="status">{message}</div>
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
          <button ref={settingsButton} className="icon-control pointer-events-auto" type="button" aria-label="Settings"
            aria-haspopup="dialog" aria-expanded={showSettings} onClick={() => { setShowGuide(false); setShowSettings(true); }}>
            <Settings2 size={20} strokeWidth={1.65} aria-hidden="true" />
          </button>
          <span className="camera-filter pointer-events-auto" aria-label="Current filter">{filter}</span>
        </div>
        <div className="camera-capture pointer-events-auto">
          <button className="shutter-button" type="button" aria-label="Take a photo" disabled={photoBusy} onClick={onCapture}>
            <Camera size={24} strokeWidth={1.6} aria-hidden="true" />
          </button>
          <button className="icon-control record-button" type="button" aria-label={captureStatus === 'recording' ? 'Stop recording' : 'Record video'} disabled={captureStatus === 'preparing' || captureStatus === 'saving'} onClick={onRecord}>
            {captureStatus === 'recording' ? <Square size={18} fill="currentColor" aria-hidden="true" /> : <Video size={20} strokeWidth={1.65} aria-hidden="true" />}
          </button>
        </div>
      </div>
      {showSettings && <SettingsPanel settings={settings} onChange={onSettingsChange} onClose={closeSettings} />}
      {showGuide && <GestureGuide onClose={closeGuide} />}
    </>
  );
}
