# ARCHITECTURE — 기술 및 시스템 설계

## 1. 기술 스택

| 분류 | 기술 | 선정 이유 |
|---|---|---|
| Framework | React | UI 및 서비스 상태 관리 |
| Language | TypeScript | 제스처·렌더링 데이터 타입 관리 |
| Build Tool | Vite | 가벼운 SPA 개발 환경 |
| Styling | Tailwind CSS | 미니멀한 UI |
| Icon | Lucide React | 일관된 라인 아이콘 |
| Gesture Detection | MediaPipe Tasks Vision (`@mediapipe/tasks-vision`) | 손·얼굴 랜드마크 추출 |
| Camera | MediaDevices API | 실시간 웹캠 영상 |
| Rendering | Canvas 2D → WebGL2 | 비눗방울 및 영상 효과 |
| Shader | GLSL | 빛 반사, 색수차, 굴절 |
| Animation | requestAnimationFrame | 실시간 렌더링 |
| Audio | Web Audio API | 비눗방울 및 셔터 효과음 |
| Photo Export | Canvas API | JPEG 파일 생성 |
| Video Export | MediaRecorder | 합성 영상 녹화 |
| Storage | localStorage | 설정값 저장 |
| Unit Test | Vitest | 제스처 판정 및 물리 로직 테스트 |
| E2E Test | Playwright | 사용자 흐름 테스트 |
| Deployment | Vercel | HTTPS 기반 정적 배포 |

## 2. 시스템 아키텍처

```mermaid
flowchart TD
  A[Webcam: getUserMedia] --> B[Video Frame: 원본 텍스처, 크롭, 좌우 반전]
  A --> C[MediaPipe Tracking: Hand / Face Landmarker]
  C --> D[Gesture Engine: Make / Blow / Release / Pop]
  D --> E[Bubble Engine: 크기, 물리, 충돌, 질감]
  B --> F[Compositor / Post FX]
  E --> F
  F --> G[Output Canvas: 합성, 필터, 노이즈, 날짜]
  G --> H[Live Preview]
  G --> I[JPEG Export]
  G --> J[Video Export]
  K[React UI: 가이드, 설정, 촬영 제어] --> D
  K --> F
  K --> I
  K --> J
```

모든 영상 처리와 인식은 사용자 브라우저 내부에서 진행한다. 서버에 프레임 및 랜드마크를 전송하지 않고, 사진·영상 파일은 기기로 다운로드한다. 사용자 설정 외에는 영속 저장하지 않는다.

### 설계 원칙

- React UI와 실시간 렌더링 엔진을 분리한다. React는 설정, 팝오버, 녹화 상태 등 UI 상태만 관리한다.
- 매 프레임의 랜드마크·비눗방울 좌표는 React State가 아닌 엔진 내부에서 관리한다.
- 모델 추론 주기와 화면 렌더링 주기를 분리한다. 필요시 Web Worker로 추론 분리를 검토한다.
- 카메라 영상과 랜드마크에 동일한 크롭·좌우 반전 좌표 변환을 적용한다.
- 비눗방울 물리·제스처·렌더링·필터·저장 모듈은 독립적으로 테스트 가능하게 구성한다.
- 카메라를 종료하거나 컴포넌트를 해제할 때 MediaStream 트랙, 모델, RAF, GPU 및 녹화 자원을 정리한다.

## 3. 폴더 구조

Feature-Based 구조를 개인 프로젝트 규모에 맞게 사용한다. 모든 파일을 미리 만들 필요 없이 단계별로 추가한다.

```text
bubble-jpg/
├── public/
│   ├── models/             # MediaPipe 모델
│   ├── wasm/               # 인식 런타임
│   └── assets/             # 비눗방울, 효과음, 폰트
├── src/
│   ├── app/
│   │   └── App.tsx
│   ├── components/
│   │   └── ui/
│   ├── features/
│   │   ├── onboarding/
│   │   ├── camera/
│   │   │   ├── useCamera.ts
│   │   │   ├── CameraCanvas.tsx
│   │   │   └── coordinateMapper.ts
│   │   ├── tracking/
│   │   │   ├── handTracker.ts
│   │   │   ├── faceTracker.ts
│   │   │   ├── gestureDetector.ts
│   │   │   └── gestureMachine.ts
│   │   ├── bubbles/
│   │   │   ├── bubbleEngine.ts
│   │   │   └── bubble.types.ts
│   │   ├── filters/
│   │   │   └── filterPresets.ts
│   │   ├── capture/
│   │   │   ├── photoCapture.ts
│   │   │   ├── videoRecorder.ts
│   │   │   └── downloadFile.ts
│   │   └── settings/
│   │       └── useSettings.ts
│   ├── engine/
│   │   ├── renderer/
│   │   │   ├── canvasRenderer.ts
│   │   │   └── webglRenderer.ts
│   │   ├── physics/
│   │   │   ├── bubblePhysics.ts
│   │   │   └── collision.ts
│   │   └── shaders/
│   │       ├── bubble.frag.glsl
│   │       └── postprocess.frag.glsl
│   ├── hooks/
│   ├── lib/
│   ├── types/
│   └── styles/
├── tests/
├── docs/
├── AGENTS.md
├── README.md
├── package.json
└── vite.config.ts
```

| 파일 | 역할 |
|---|---|
| `useCamera.ts` | 권한 요청, 영상 스트림 생명주기 |
| `CameraCanvas.tsx` | 카메라 출력 |
| `coordinateMapper.ts` | 크롭·반전 좌표 변환 |
| `handTracker.ts`, `faceTracker.ts` | 손·얼굴 랜드마크 추출 |
| `gestureDetector.ts`, `gestureMachine.ts` | 제스처 판정·상태 관리 |
| `bubbleEngine.ts`, `bubble.types.ts` | 비눗방울 생성·제거, 데이터 타입 |
| `filterPresets.ts` | 필터별 파라미터 |
| `photoCapture.ts`, `videoRecorder.ts`, `downloadFile.ts` | JPEG 생성, 영상 녹화, 다운로드 |
| `useSettings.ts` | 설정 상태 및 저장 |
| `canvasRenderer.ts`, `webglRenderer.ts` | 초기 2D 렌더러 및 선택적 WebGL 렌더러 |
| `bubblePhysics.ts`, `collision.ts` | 이동·변형 및 충돌 감지 |
| `bubble.frag.glsl`, `postprocess.frag.glsl` | 비눗방울 및 후처리 셰이더 |

## 4. 상태 및 데이터 모델

```ts
type AppStatus =
  | 'idle'
  | 'requesting-permission'
  | 'loading-models'
  | 'ready'
  | 'error';

type RecordingStatus =
  | 'idle'
  | 'recording'
  | 'processing'
  | 'error';

type GestureState =
  | 'idle'
  | 'ready'
  | 'blowing'
  | 'releasing';
```

녹화 상태는 서비스 상태와 분리한다. 녹화 중에도 서비스 자체는 `ready`이다.

```ts
interface Bubble {
  id: string;
  x: number;
  y: number;
  radius: number;
  targetRadius: number;
  velocityX: number;
  velocityY: number;
  depth: number;
  opacity: number;
  deformation: number;
  createdAt: number;
  lifetime: number;
  phase: 'growing' | 'floating' | 'popping';
}
```

`depth`는 실제 3D 공간 복원이 아닌 가상 깊이값으로 크기, 초점 흐림, 이동 속도 조절에 활용한다.

```ts
interface CameraSettings {
  filter: 'night-flash' | 'daydream' | 'faded-memory' | 'original';
  grain: number;
  showDateStamp: boolean;
  mirrorCamera: boolean;
  soundEnabled: boolean;
}

const DEFAULT_SETTINGS: CameraSettings = {
  filter: 'night-flash',
  grain: 0.35,
  showDateStamp: false,
  mirrorCamera: true,
  soundEnabled: true,
};
```

`Original`에서는 저장된 grain 값과 관계없이 색감 및 그레인 후처리를 우회하고 비눗방울만 합성한다. 날짜는 독립 옵션이다. 프리셋별 grain 초기값과 사용자가 조절하는 전역 grain 값의 결합 정책은 기존 설계에 구체적으로 확정되지 않았으므로 PoC에서 결정한다.

## 5. 제스처 인식

MediaPipe가 제공하는 좌표를 바탕으로 자체 규칙을 정의한다. 실제 바람 감지가 아닌 입 모양 기반의 인터랙션이며 마이크를 사용하지 않는다.

### 5.1 원 모양 감지

엄지 끝 landmark 4와 검지 끝 landmark 8의 거리를 손 크기로 정규화한다.

$$d_{\text{pinch}}=\frac{\|p_4-p_8\|}{s_{\text{hand}}}$$

- 고정 픽셀 거리만 사용하지 않는다. 손의 카메라 거리 변화에도 안정적이어야 한다.
- 검지 관절 각도와 손 전체 형태를 함께 확인해 단순 집기와 OK 제스처를 가능한 한 구분한다.
- 원 감지 시 엄지·검지 사이에 얇은 비누막을 표시한다.

### 5.2 입 모양 감지

입술 좌표에서 높이와 너비 비율을 계산하고 Face Landmarker의 `mouthPucker`, `mouthFunnel` 등의 Blendshape 점수를 조합한다.

$$r_{\text{mouth}}=\frac{h_{\text{mouth}}}{w_{\text{mouth}}}$$

입을 오므리고 있는 시간 동안 크기를 증가시킨다. 손이 입을 가리는 상황에서 얼굴 추적 손실을 일시적으로 허용한다.

### 5.3 상태 전환

```mermaid
stateDiagram-v2
  [*] --> IDLE
  IDLE --> READY: 원 모양 감지
  READY --> IDLE: 원 해제 / 취소
  READY --> BLOWING: 입 오므림
  BLOWING --> RELEASING: 입 닫기 또는 원 해제
  RELEASING --> IDLE: 비눗방울 분리 완료
```

떠다니는 비눗방울은 제스처 상태와 독립적으로 유지한다. 터뜨리기는 검지만 펼쳐진 상태에서 floating 비눗방울에 대해 처리하며 생성 중인 객체에는 적용하지 않는다.

### 5.4 오인식 방지 및 초기값

| 파라미터 | 초기값 / 목표 |
|---|---|
| OK 제스처 유지 시간 | 150ms |
| 입 모양 유지 시간 | 120ms |
| 인식 손실 허용 시간 | 200ms |
| 비눗방울 성장 시간 | 최대 4초 |
| 터뜨리기 재입력 제한 | 120ms |
| 인식 모델 실행 주기 | 15~24fps |
| 화면 렌더링 주기 | 30~60fps |

- 히스테리시스: 원을 만드는 기준과 해제하는 기준을 다르게 하여 경계값에서 상태가 반복적으로 전환되는 것을 방지한다.
- EMA 등 좌표 평활화로 떨림을 완화한다.
- 손 크기, 카메라 거리, 조명 및 손의 입 가림 상황을 테스트해 임계값을 조정한다. 위 수치는 실측값이 아니다.
- 얼굴·손 인식 모델의 실행 주기를 제한하고 성능 문제가 있다면 Worker 분리를 검토한다.

## 6. 비눗방울 물리 및 충돌

### 크기 증가

$$r(t)=\min(r_{\max},r_0+kt)$$

입을 오므리는 시간이 길어질수록 비눗방울이 커진다. 이전 시뮬레이션 예시의 0.2~4초와 `10 + duration × 17` 픽셀 반지름은 설명용으로 실제 값은 구현 시 조정한다.

### 이동

$$x_{t+\Delta t}=x_t+v_x\Delta t$$

$$y_{t+\Delta t}=y_t+v_y\Delta t$$

사인 함수 및 작은 랜덤 변화를 혼합해 천천히 떠오르고 좌우로 흔들리도록 한다. 크기와 가상 깊이에 따라 속도·초점 흐림을 달리한다.

| 상황 | 시각 효과 |
|---|---|
| 생성 및 성장 | 손가락 사이에서 시작하고 얇은 막의 무지갯빛 변화 |
| 분리 | 타원으로 살짝 찌그러졌다가 원형 복원 |
| 이동 | 천천히 상승하고 좌우로 흔들림 |
| 주변 손 움직임 | 가까운 비눗방울이 약간 밀림 (핵심 완료 후 추가) |
| 터짐 | 작은 물방울, 짧은 팝 효과음 |
| 수명 종료 | 화면 밖으로 사라지거나 자연스럽게 터짐 |

### 충돌

검지 끝 좌표 `p`, 비눗방울 중심 `c`, 반지름 `r`에 대해 다음 조건을 사용한다.

$$\|p-c\|\leq r$$

검지만 펼친 경우에 활성화하고 생성 중인 비눗방울은 제외한다. 빠른 손동작으로 객체를 통과하는 문제는 이전 프레임~현재 프레임 검지 좌표 선분에 대한 충돌 검사로 보완한다.

## 7. 사진 및 영상 저장

- 최종 합성 Canvas의 현재 프레임을 `toBlob('image/jpeg', ...)`로 변환한다.
- `captureStream()`과 `MediaRecorder`로 최종 Canvas의 영상을 녹화한다. `MediaRecorder.isTypeSupported()`로 지원 포맷을 확인하고 MP4 또는 WebM으로 다운로드한다.
- UI는 Canvas 외부 DOM 요소로 배치해 저장 결과물에서 제외한다. 날짜만 옵션에 따라 Canvas에 합성한다.
- 현재 보이는 크롭을 그대로 저장하는 WYSIWYG 방식. 4:3 강제하지 않음.
- 마이크 접근을 요청하지 않는다. 효과음의 영상 녹화 포함 여부는 이전 설계에서 확정하지 않았으므로 구현 전 결정한다.
- 다운로드용 Object URL 등 임시 리소스를 정리한다. 브라우저 설정에 따라 다운로드 위치를 선택해야 할 수 있다.

## 8. 기술 참고 자료

- [MediaPipe Hand Landmarker — Web](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js)
- [MediaPipe Face Landmarker — Web](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js)
- [MDN getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- [MDN Canvas toBlob](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob)
- [MDN Canvas captureStream](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/captureStream)
- [MDN MediaRecorder.isTypeSupported](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static)
- [MDN Fullscreen API](https://developer.mozilla.org/en-US/docs/Web/API/Fullscreen_API)

그래픽 상세는 [RENDERING.md](RENDERING.md), 개발 순서는 [TASKS.md](TASKS.md)를 참조한다.
