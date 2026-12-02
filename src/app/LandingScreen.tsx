import { ArrowRight, LoaderCircle } from "lucide-react";
import { GestureSteps } from "./GestureGuide";

export function LandingScreen({
  requesting, error, onStart,
}: {
  requesting: boolean;
  error?: { title: string; message: string };
  onStart: () => void;
}) {
  return (
    <section className="landing-screen relative z-10 grid min-h-dvh place-items-center px-5 text-center" aria-labelledby="brand">
      <div className="landing-content grid justify-items-center">
        <div>
          <h1 id="brand" className="brand landing-brand">bubble.jpg</h1>
          <p className="landing-tagline">make a circle. blow a bubble. pop it.</p>
        </div>
        <GestureSteps compact />
        {error && (
          <div className="landing-feedback" role="alert">
            <h2>{error.title}</h2>
            <p>{error.message}</p>
          </div>
        )}
        {requesting ? (
          <div className="landing-feedback" role="status">
            <LoaderCircle size={22} strokeWidth={1.6} aria-hidden="true" className="camera-spinner mx-auto" />
            <h2>allow camera access</h2>
            <p>Please allow camera access in your browser.</p>
          </div>
        ) : (
          <button className="start-button inline-flex items-center justify-between gap-6" type="button" onClick={onStart}>
            {error ? "Try again" : "Enable camera"}
            <ArrowRight size={18} strokeWidth={1.65} aria-hidden="true" />
          </button>
        )}
        <p className="privacy-note">your camera stays on your device.</p>
      </div>
      <footer className="landing-credit" aria-label="Creator credit">
        made by <a href="https://github.com/yunzaex" target="_blank" rel="noopener noreferrer" aria-label="yunzaex on GitHub (opens in a new tab)">yunzaex</a>
      </footer>
    </section>
  );
}
