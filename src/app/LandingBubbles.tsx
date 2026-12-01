import { useEffect, useRef } from "react";
import { CanvasBubbleRenderer } from "../engine/bubbleRenderer";
import { createBubble } from "../features/bubbles/bubblePhysics";

const layout = [
  [0.11, 0.24, 59, 2],
  [0.82, 0.19, 46, 5],
  [0.91, 0.72, 76, 6],
  [0.15, 0.82, 41, 3],
  [0.76, 0.85, 17, 0],
] as const;

export function LandingBubbles({ visible }: { visible: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (!visible) {
      const release = window.setTimeout(() => { canvas.width = canvas.height = 1; }, 400);
      return () => window.clearTimeout(release);
    }
    const context = canvas.getContext("2d");
    if (!context) return;
    const renderer = new CanvasBubbleRenderer();
    const bubbles = layout.map(([, , radius, material], i) => ({
      ...createBubble(0, 0, { radius, rotation: 0.28 * i }), material, phase: i * 1.6,
    }));
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const started = performance.now();
    let frame = 0;
    let lastDraw = -100;
    function draw(now: number) {
      const width = canvas!.clientWidth;
      const height = canvas!.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round(height * ratio);
      if (canvas!.width !== pixelWidth) canvas!.width = pixelWidth;
      if (canvas!.height !== pixelHeight) canvas!.height = pixelHeight;
      context!.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
      context!.clearRect(0, 0, width, height);
      const seconds = motion.matches ? 0 : (now - started) / 1000;
      const size = Math.min(1, width / 800);
      for (const [i, [x, y, radius]] of layout.entries()) {
        const bubble = bubbles[i];
        bubble.x = width * x + 15 * size * Math.sin(seconds * 0.29 + i);
        bubble.y = height * y + 23 * size * Math.sin(seconds * 0.24 + i * 0.9);
        bubble.radius = radius * size;
        bubble.age = seconds * 0.1;
      }
      renderer.draw(context!, bubbles);
      lastDraw = now;
    }
    function animate(now: number) {
      if (now - lastDraw >= 33) draw(now);
      frame = requestAnimationFrame(animate);
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (motion.matches) draw(performance.now());
      else frame = requestAnimationFrame(animate);
    }
    sync();
    const resize = new ResizeObserver(() => draw(performance.now()));
    resize.observe(canvas);
    motion.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      motion.removeEventListener("change", sync);
    };
  }, [visible]);

  return <canvas ref={ref} className="landing-bubbles absolute inset-0 size-full pointer-events-none" data-visible={visible} aria-hidden="true" />;
}
