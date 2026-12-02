import { useEffect, useRef } from "react";
import { X } from "lucide-react";

const gestures = [
  {
    label: "make a circle",
    detail: "Touch your thumb and index finger together.",
    path: "M22 49v-4.5C15 40.5 11 36 11 29.5c0-6.3 4-11.5 10-13.4 4.3-3.2 10.2-2 13 3.9l2-12.2c.5-2.5 1.8-3.6 3.6-3.3 1.7.3 2.5 1.8 2.2 4L39.7 21l4.5-12.7c.8-2.2 2.2-3.1 4-2.5 1.6.6 2.2 2.2 1.5 4.3L45.5 23l5.4-8.5c1.2-1.9 2.8-2.3 4.3-1.2 1.3 1 1.4 2.5.5 4.2l-6.1 12.2c-.7 7.6-3.3 12.1-7 15V49M23.2 20c-4.3 0-7.3 3.3-7.3 7.4s2.9 7 6.9 7c4.3 0 7.7-3.4 7.7-7.5 0-3.8-3.1-6.9-7.3-6.9Zm-.7 0c-.9-1-1.4-2.4-1.5-3.9m9.5 10.8c2.5.2 4.2 1.3 5.4 3.2",
  },
  {
    label: "blow a bubble",
    detail: "Hold the circle near your mouth and round your lips.",
    path: "M11 47l2.4-7.3C7.9 35.6 6.1 30 7 23.4 8.2 14 14.2 7.5 23.3 7.5c7 0 11.6 4.8 12 12.1l.2 2.4 4 4c.8.9.3 2.2-.9 2.4l-3.2.6c.3 1 1.6 1.7 3.5 1.9 1.8.2 2.1 1.9.6 2.5l-1.7.6c1.8.8 1.7 2.2.1 2.8l-2.9.8c-.9.3-1.1 1-1.1 2.2 0 3.8-4 5.2-8.3 4l-1.3 4.4M26.3 21.2q1.8 1.3 3.8.2m12.2 9 2.9-1.4m-2.9 5.3 2.9 1.3M55 26.4a7.2 7.2 0 1 0 0 14.4 7.2 7.2 0 0 0 0-14.4Zm-4.1 5.8a4.5 4.5 0 0 1 2.5-2.6",
  },
  {
    label: "let it float",
    detail: "Relax your lips or release your fingers.",
    path: "M35 12a12 12 0 1 0 0 24 12 12 0 0 0 0-24Zm-7 9a7 7 0 0 1 4-4m17 1V7m-4 4 4-4 4 4M21 37l-4 6m9-3-2 7",
  },
  {
    label: "pop it",
    detail: "Touch a bubble with your index finger.",
    path: "M29 47l-6-11a3 3 0 0 1 5-4l3 3 6-13a3 3 0 0 1 5 2l-3 8 6-2c2-1 4 1 4 3l-1 6a11 11 0 0 1-8 9m1-30 2-4m-5 2-1-4m10 9 4-2m-23 1a10 10 0 1 1 14-13",
  },
];

export function GestureSteps({ compact = false }: { compact?: boolean }) {
  const steps = compact ? [gestures[0], gestures[1], gestures[3]] : gestures;
  return (
    <ol className={compact ? "landing-steps" : "guide-steps"}>
      {steps.map(({ label, detail, path }) => (
        <li key={label}>
          <svg viewBox="0 0 64 54" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={path} />
          </svg>
          <div>
            <h3>{label}</h3>
            {!compact && <p>{detail}</p>}
            {compact && label === "blow a bubble" && <p>then let it float</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function GestureGuide({ onClose }: { onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeButton.current?.focus();
  }, []);
  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <>
      <div className="guide-backdrop absolute inset-0" aria-hidden="true" onClick={onClose} />
      <section
        className="gesture-guide"
        id="gesture-guide"
        role="dialog"
        aria-labelledby="guide-title"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="guide-title">how to play</h2>
          <button ref={closeButton} className="icon-control" type="button" aria-label="Close guide" onClick={onClose}>
            <X size={20} strokeWidth={1.65} aria-hidden="true" />
          </button>
        </div>
        <GestureSteps />
        <p className="guide-shortcuts">Space photo · R record · F fullscreen<br />H controls · G guide · S settings · Esc close</p>
      </section>
    </>
  );
}
