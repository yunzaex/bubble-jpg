# bubble.jpg

## Project Overview

An interactive webcam experience inspired by nostalgic
2000s digital camera photography and real soap bubbles.

Users create bubbles with hand and mouth gestures,
pop them with their index fingers, and optionally
capture photos or record videos.

## Tech Stack

- React + TypeScript + Vite
- Tailwind CSS
- Lucide React
- MediaPipe Tasks Vision
- Canvas 2D / WebGL2 / GLSL
- Browser Media APIs
- Vercel

## Product Principles

- Prioritize visual quality and natural interactions.
- Keep the camera interface minimal and full-screen.
- Do not introduce a backend, database, authentication,
  gallery, scoring system, or unnecessary pages.
- Do not request microphone access.
- Make date stamps optional and abled by default.
- Export photos and videos directly to the user's device.
- Do not include UI controls or watermarks in exported media.

## Architecture Rules

- Separate React UI from real-time rendering logic.
- Do not update React state for every video frame.
- Keep gesture detection, bubble physics, rendering,
  filters, and media export independently testable.
- Use consistent coordinate transforms for camera frames
  and landmarks.
- Combine bubbles and webcam frames before post-processing.
- Release camera tracks and animation loops when finished.
- Detect browser recording support at runtime.
- Render bubbles with WebGL2/GLSL by default and keep Canvas 2D as the fallback.
- Composite video, bubbles, and effects into one exportable Canvas. Keep debug
  overlays and controls out of future exports. Preserve simulation state across
  renderer switches and WebGL context loss or restoration.

## Design Rules

- Digicam nostalgia, not fantasy or magical aesthetics.
- Realistic transparency and irregular light reflections.
- No decorative hearts, stars, or fairy particles.
- Use restrained monochrome UI and small line icons.
- Use Fascinate Regular 400 for the brand only.
- Use Rokkitt for taglines, timestamps, and recording labels.
- Use Inter for general UI and guidance; Pretendard as a Korean fallback.
- Use Rokkitt 500 and #E6A34A for the optional date stamp.
- Follow the latest typography specification in docs/DESIGN.md.

## Development Workflow

- Follow the current task scope.
- Implement and verify small features incrementally.
- Run type checks, linting, and relevant tests.
- Report assumptions and unverified behavior.
- Do not silently introduce additional features.
- Keep README and implementation documentation updated.
- Do not treat illustrative thresholds or visual parameters as measured results.
- Preserve the working title bubble.jpg until a rename is explicitly approved.

## Source of Truth

- `docs/PRD.md`: product scope and requirements.
- `docs/DESIGN.md`: latest design system and screen states.
- `docs/ARCHITECTURE.md`: technical structure and gesture logic.
- `docs/RENDERING.md`: bubble materials and post-processing.
- `docs/TASKS.md`: phases and task dependencies.
- `docs/QUALITY.md`: acceptance criteria and unresolved decisions.
- `docs/CODEX_PHASE0.md`: initial proof-of-concept scope.
