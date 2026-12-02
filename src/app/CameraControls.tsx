import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CircleHelp, Maximize, Minimize, Settings2, Square, Video, VideoOff } from "lucide-react";
import type { CaptureStatus } from "../features/capture/useCapture";
import { SettingsPanel } from "./SettingsPanel";
import type { CameraSettings } from "../features/settings/settings";
import { GestureGuide } from "./GestureGuide";

export function CameraControls({
  filter, settings, onSettingsChange, onStop, onCapture, onRecord, captureStatus, photoBusy, elapsed, message,
  onSound, onPopSoundUnlock, canAutoHide,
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
  onSound: (effect: "photo" | "record-start" | "record-stop") => void;
  onPopSoundUnlock: () => void;
  canAutoHide: boolean;
}) {
  const [showGuide, setShowGuide] = useState(false);
  const guideButton = useRef<HTMLButtonElement>(null);
  const [showSettings, setShowSettings] = useState(false);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const [fullscreen, setFullscreen] = useState(Boolean(document.fullscreenElement));
  const [uiVisible, setUiVisible] = useState(true);
  const [manualHidden, setManualHidden] = useState(false);
  const [fullscreenError, setFullscreenError] = useState("");
  const hideTimer = useRef(0);

  const toggleFullscreen = useCallback(async () => {
    if (captureStatus === "recording") return;
    try {
      setFullscreenError("");
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        const stage = document.querySelector<HTMLElement>(".camera-stage");
        if (!stage?.requestFullscreen) { setFullscreenError("Fullscreen is not available in this browser."); return; }
        await stage.requestFullscreen();
      }
    } catch { setFullscreenError("Fullscreen could not be changed."); }
  }, [captureStatus]);

  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => {
    function reveal() {
      setUiVisible(true);
      setManualHidden(false);
      window.clearTimeout(hideTimer.current);
      if (canAutoHide && !showGuide && !showSettings && captureStatus !== "recording") {
        hideTimer.current = window.setTimeout(() => setUiVisible(false), 3000);
      }
    }
    reveal();
    window.addEventListener("pointermove", reveal);
    window.addEventListener("touchstart", reveal, { passive: true });
    window.addEventListener("focusin", reveal);
    return () => {
      window.clearTimeout(hideTimer.current);
      window.removeEventListener("pointermove", reveal);
      window.removeEventListener("touchstart", reveal);
      window.removeEventListener("focusin", reveal);
    };
  }, [showGuide, showSettings, captureStatus, canAutoHide]);

  useEffect(() => {
    const unlock = () => onPopSoundUnlock();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [onPopSoundUnlock]);

  useEffect(() => {
    function shortcuts(event: KeyboardEvent) {
      if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || target?.closest("input, textarea, select, button, [role=slider], [contenteditable=true]")) return;
      if (event.repeat) return;
      const key = event.key.toLowerCase();
      if (event.key === "Escape") return;
      if ([" ", "r", "f", "h", "g", "s"].includes(key) || event.code === "Space") event.preventDefault();
      if ((event.code === "Space" || event.key === " ") && captureStatus !== "preparing" && captureStatus !== "saving") onCapture();
      else if (key === "r" && captureStatus !== "preparing" && captureStatus !== "saving") onRecord();
      else if (key === "f") void toggleFullscreen();
      else if (key === "h" && captureStatus !== "recording") setManualHidden((hidden) => {
        const nextHidden = !hidden;
        window.clearTimeout(hideTimer.current);
        setUiVisible(!nextHidden);
        if (!nextHidden && canAutoHide) hideTimer.current = window.setTimeout(() => setUiVisible(false), 3000);
        return nextHidden;
      });
      else if (key === "g") { setShowSettings(false); setShowGuide((open) => !open); }
      else if (key === "s") { setShowGuide(false); setShowSettings((open) => !open); }
      onPopSoundUnlock();
    }
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  }, [captureStatus, onCapture, onRecord, onPopSoundUnlock, canAutoHide, toggleFullscreen]);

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
      {fullscreenError && <div className="capture-message fullscreen-message" role="status">{fullscreenError}</div>}
      <header className={`camera-top camera-controls pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between ${uiVisible && !manualHidden ? "is-visible" : "is-hidden"}`}>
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
          <button className="icon-control" type="button" onClick={() => void toggleFullscreen()} disabled={captureStatus === "recording"} aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"} title={captureStatus === "recording" ? "Stop recording before changing fullscreen" : fullscreen ? "Exit fullscreen" : "Fullscreen"}>
            {fullscreen ? <Minimize size={20} strokeWidth={1.65} aria-hidden="true" /> : <Maximize size={20} strokeWidth={1.65} aria-hidden="true" />}
          </button>
          <button className="icon-control" type="button" onClick={onStop} aria-label="Stop camera" title="Stop camera">
            <VideoOff size={20} strokeWidth={1.65} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div className={`camera-dock camera-controls pointer-events-none absolute inset-x-0 bottom-0 z-10 ${uiVisible && !manualHidden ? "is-visible" : "is-hidden"}`}>
        <div className="camera-dock-start flex items-center gap-2">
          <button ref={settingsButton} className="icon-control pointer-events-auto" type="button" aria-label="Settings"
            aria-haspopup="dialog" aria-expanded={showSettings} onClick={() => { setShowGuide(false); setShowSettings(true); }}>
            <Settings2 size={20} strokeWidth={1.65} aria-hidden="true" />
          </button>
          <span className="camera-filter pointer-events-auto" aria-label="Current filter">{filter}</span>
        </div>
        <div className="camera-capture pointer-events-auto">
          <button className="shutter-button" type="button" aria-label="Take a photo" disabled={photoBusy} onClick={() => { onSound("photo"); onCapture(); }}>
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
