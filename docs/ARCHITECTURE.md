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
| Rendering | WebGL2/GLSL + 최종 Canvas 2D 합성 | WebGL2 기본 방울 렌더러, Canvas 2D 대체 경로 |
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
│   │   ├── scene.ts
│   │   ├── bubbleRenderer.ts
│   │   ├── webglBubbleRenderer.ts
│   │   ├── bubbleShader.ts
│   │   └── bubbleFeedback.ts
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
| `CameraScene.tsx` | 출력 및 디버그 Canvas, 지연 로딩과 재시도, 조작 UI 연결 |
| `LandingScreen.tsx`, `GestureGuide.tsx`, `CameraControls.tsx` | 최초 진입, 재사용 제스처 그림과 팝오버, 활성 제어 및 후속 동작 연결점 |
| `coordinateMapper.ts` | 크롭·반전 좌표 변환 |
| `handTracker.ts`, `faceTracker.ts` | 손·얼굴 랜드마크 추출 |
| `gestureDetector.ts`, `gestureMachine.ts` | 제스처 판정·상태 관리 |
| `bubbleEngine.ts`, `bubble.types.ts` | 비눗방울 생성·제거, 데이터 타입 |
| `filterPresets.ts` | 필터별 파라미터 |
| `photoCapture.ts`, `videoRecorder.ts`, `downloadFile.ts` | JPEG 생성, 영상 녹화, 다운로드 |
| `useSettings.ts` | 설정 상태 및 저장 |
| `scene.ts`, `bubbleRenderer.ts`, `webglBubbleRenderer.ts` | 최종 합성, Canvas 2D 대체, WebGL2 기본 방울 렌더러 |
| `bubblePhysics.ts`, `collision.ts` | 이동·변형 및 충돌 감지 |
| `bubbleShader.ts` | 비눗방울 GLSL 셰이더 |
| `postprocess.ts`, `postprocessShader.ts` | 합성된 프레임에 공통 색 보정, 고정 그레인 및 비네팅 적용 |

### 현재 합성 및 후처리 경계

`scene.ts`가 카메라 크롭·미러링과 최대 DPR 3의 최종 Canvas를 관리한다. CSS 픽셀로 저장한 동일한 방울을 WebGL2 또는 Canvas 2D가 읽는다. WebGL2는 투명 버퍼에 모아서 그리고, 그 버퍼를 최종 Canvas에 1:1로 합성한다. 카메라 위에 방울과 비누막·터짐을 합쳐 하나의 프레임을 만든다. GPU 초기화나 복구에 실패하면 Canvas 2D가 같은 프레임을 이어서 렌더링한다. 컨텍스트가 돌아오면 자원만 다시 만들며 카메라나 시뮬레이션은 재시작하지 않는다.

색 보정이 켜진 프레임은 같은 크기의 Canvas 2D에서 한 번 합성한다. WebGL 호환 셰이더가 이 프레임을 재사용 텍스처에 올려 화면 전체를 한 번 그리고, 화면에 연결된 고정 Canvas에 1:1로 전달한다. 기존 WebGL2 방울 레이어와 Canvas 2D 방울 대체 경로에 같은 셰이더를 적용할 수 있다. GPU 경로가 실패하면 네이티브 Canvas 필터와 합성 연산으로 근사한다. Original은 최종 Canvas에 직접 합성해 중간 텍스처 업로드를 생략한다. 색 보정에 JS 픽셀 읽기나 GPU readback을 사용하지 않는다.

최종 Canvas는 화면과 향후 JPEG·`captureStream()`의 단일 출처다. 동일한 CSS 크롭·반전·최대 DPR 3 정책을 양쪽 방울 렌더러, 합성 버퍼, 최종 Canvas에 적용한다. 랜드마크·기준점·충돌 위치는 같은 좌표의 독립된 개발 오버레이 Canvas에 그린다. 핸들러는 필터 설정값만 장면에 전달하므로 필터 조작이 추론이나 RAF를 재시작하지 않는다.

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
  grain: 0.45,
  showDateStamp: true,
  mirrorCamera: true,
  soundEnabled: true,
};
```

`Original`은 카메라·방울·터짐 합성에 후처리를 적용하지 않는다. 사용자가 실제 웹캠으로 확정한 [프리셋 값](RENDERING.md)은 `filterPresets.ts`에 있다. `createFilterSettings()`는 Night Flash로 시작하고 각 선택과 초기화에 독립적인 설정 사본을 제공한다. 프리셋 선택 시 그레인도 해당 기본값인 Night Flash 0.45, Daydream 0.70, Faded Memory 0.75, Original 0.00으로 설정한다. 같은 프리셋 안에서는 그레인만 조정할 수 있고 Filter Lab의 임시 Original 비교에서 돌아오면 조정값을 유지한다. 날짜는 독립적인 서비스 옵션이며 후처리 뒤 최종 Canvas에 합성한다.

### T16 설정 소유권과 좌표 정책

`settings.ts`가 기본값·필드 검증·저장 I/O·서비스 필터 변환을 소유하고 `useSettings.ts`는 App에서 한 번 상태를 유지한다. `bubble-jpg-settings-v1`에 다섯 설정만 저장한다. JSON 손상은 전체 기본값으로 복원하고, 필드별 누락·잘못된 타입은 해당 기본값으로 대체한다. Grain은 유한한 숫자만 받고 0–1로 제한하며 누락 시 선택 프리셋의 값을 사용한다. Original의 Grain은 항상 0이다. 지원하지 않는 필터 ID는 Night Flash로 대체한다. 접근·쓰기 실패는 현재 세션 상태 사용을 방해하지 않는다. 초기화·재저장 시 알 수 없는 키는 제거한다.

CameraScene은 서비스 필터와 별도의 일시적인 Filter Lab 미리보기를 가진다. 프리셋 정의는 공유하고 Lab은 제어 컴포넌트로 연결한다. Lab 조정은 영속화하지 않는다. 일반 설정에서 명시적인 조작을 하면 Lab 미리보기와 비교를 해제하고 서비스 설정을 적용한다. 장면의 `setFilter`·`setPresentation`에 값만 전달하므로 카메라·모델·RAF·방울 인스턴스는 재시작하지 않는다. 설정 패널 자체 상태는 CameraControls에 둔다.

`coverFrame(..., mirrored)`에 중앙 크롭과 반전 정책을 담는다. 기존 이름인 `mirrorLandmark`는 이 필드에 따라 원본 정규화 점을 화면 CSS 좌표로 투영한다. 카메라 영상만 그리는 순간에 동일한 반전 변환을 적용한다. 최종 Canvas/DOM 전체를 반전시키지 않으므로 날짜와 UI는 항상 정방향이다. 손·얼굴 검출과 제스처 판정은 기존 입력 좌표를 계속 사용한다. 막·성장 기준점·검지 충돌·디버그에 같은 frame을 전달한다.

떠다니는 방울과 터짐 효과는 화면 CSS 좌표에 머무르며 반전 전후 위치·속도·객체를 바꾸지 않는다. 활성 막과 성장 방울은 캐시된 원본 손 좌표를 새 frame으로 투영하여 반전된 손을 따라간다. 성장 객체·크기·재질·상태 머신은 유지한다. 이전 검지 위치와 새 위치는 반전 전환을 가로질러 선분 충돌에 사용하지 않는다. 반전 필드가 달라지면 충돌 캐시만 비우고 새 위치부터 다시 검사한다.

`dateStamp.ts`는 로컬 날짜와 반응형 CSS 좌표로 날짜를 그린다. 최종 출력에서 카메라+방울+터짐 → 필터/그레인 → 날짜 순서다. DPR은 출력 컨텍스트 변환으로만 적용한다. `document.fonts.load`로 Rokkitt 500을 요청하고 실제 font face 준비 전에는 날짜를 생략한다. 준비 뒤 다음 RAF부터 표시하며 fallback 서체 깜빡임·중복 DOM 날짜를 피한다. 서체 로드 실패 시 카메라는 유지하며 날짜가 켜진 캡처는 최대 2.5초 대기 후 실패를 안내한다.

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

입술 안쪽 위·아래의 중점과 엄지·검지 다각형의 중심 사이의 2D 거리를 볼 사이 너비(랜드마크 234·454)로 나눈다. 카메라 비율을 보정한 좌표에서 계산하며 화면 크롭은 합성과 검지 충돌에 적용한다. 근접 진입 기준은 0.42, 이탈 기준은 0.57이다. 손이 입을 가려 검출이 잠시 끊기면 상태를 유예하고 성장 시간은 정지한다.

### 5.3 상태 전환

```mermaid
stateDiagram-v2
  [*] --> IDLE
  IDLE --> READY: 원 모양 유지
  READY --> IDLE: 원 해제 / 취소
  READY --> BLOWING: 원과 입 모양 유지 및 근접
  BLOWING --> RELEASING: 입 풀기 / 원 해제 / 거리 이탈
  RELEASING --> READY: 원 유지
  RELEASING --> IDLE: 원 해제
```

손과 입의 유지 시간은 별도로 측정하므로 어느 쪽이 먼저 시작되어도 된다. 중립 입 재입력 제한은 다음 성장에만 적용하며 원이 유지되면 분리 직후 막을 다시 표시한다. 떠다니는 방울은 제스처 상태와 독립적으로 유지한다. 검지만 펼친 상태는 떠다니는 방울을 터뜨릴 때 사용한다.

### 5.4 오인식 방지 및 초기값

| 파라미터 | 초기값 / 목표 |
|---|---|
| OK 제스처 유지 시간 | 150ms |
| 입 모양 유지 시간 | 120ms |
| 입 모양 해제 확인 | 90ms |
| 재입력용 중립 입 | 100ms |
| 인식 손실 허용 시간 | 200ms |
| 비눗방울 성장 시간 | 최대 4초 |
| 근접 진입 / 이탈 | 얼굴 너비의 0.42 / 0.57 |
| 인식 모델 실행 주기 | 15~24fps |
| 화면 렌더링 주기 | 30~60fps |

- 히스테리시스: 원을 만드는 기준과 해제하는 기준을 다르게 하여 경계값에서 상태가 반복적으로 전환되는 것을 방지한다.
- EMA 등 좌표 평활화로 떨림을 완화한다.
- 손 크기, 카메라 거리, 조명 및 손의 입 가림 상황을 테스트해 임계값을 조정한다. 위 수치는 실측값이 아니다.
- 얼굴·손 인식 모델의 실행 주기를 제한하고 성능 문제가 있다면 Worker 분리를 검토한다.

## 6. 비눗방울 물리 및 충돌

### 크기 증가

$$r(t)=\min(r_{\max},r_0+kt)$$

`t`는 성장 상태에서 원·입 모양·근접이 연속으로 관측된 구간의 합이다. 입을 미리 오므린 시간과 관측이 끊긴 구간은 합산에서 제외한다. 초당 17 CSS px씩 최대 4초 동안 성장한다. 막에서 구한 초기 반지름은 10–32 CSS px로 제한하고 성장은 80 CSS px에서 멈춘다. 성장 반지름은 손 위치 갱신과 별도로 유지하며 분리 시 현재 반지름과 재질을 그대로 넘긴다.

### 이동

$$x_{t+\Delta t}=x_t+v_x\Delta t$$

$$y_{t+\Delta t}=y_t+v_y\Delta t$$

화면 좌표에는 중력과 부력을 따로 두지 않는다. 각 방울은 독립적인 초기 방향, 10–24 CSS px/s의 기준 속도, 두 개의 저주파 조향 위상·주기, 느린 회전 방향과 속도, 속도 맥동을 생성한다. 초기 방향과 조향 위상은 독립시켜 어떤 시점에도 전체 진행 방향이 특정 축으로 쏠리지 않게 한다. 회전 속도는 방울마다 부호가 다른 0.012–0.032 rad/s이고, 두 조향 주파수는 0.11–0.19 rad/s와 0.035–0.07 rad/s다. 속도 맥동은 기준 속도의 0.8–1.0배이며 속도 목표는 0.9초 시정수로 혼합한다.

반지름을 포함한 이동 가능 경계에서 90 CSS px 안으로 들어오면 smoothstep 압력과 3.2의 조향 가중치로 안쪽을 향한다. 수치 오차나 큰 프레임 간격으로 경계를 넘었을 때만 중심을 경계로 제한하고 법선 속도의 35%를 반사한다. 물리 적분은 호출 프레임 간격과 무관하게 최대 1/60초 서브스텝으로 나눈다. 화면 크기가 바뀌면 각 방울의 기존 이동 가능 구간 내 정규화 위치를 새 구간으로 변환해 구도와 속도·나이·재질을 유지한다. 좌우 반전은 카메라와 손 투영에만 적용하므로 떠다니는 방울 물리에는 영향을 주지 않는다.

방울 쌍의 중심 거리가 `0.86(r_1+r_2)+6px`보다 작을 때만 최대 28 CSS px/s²의 약한 분리 가속도를 적용한다. 여러 힘의 합은 정규화하고 전체 속도는 방울 기준 속도의 1.45배로 제한한다. 이는 완전한 강체 충돌이나 균등 배치가 아니므로 잠시 겹치거나 가까워질 수 있으며 위치를 순간이동시키지 않는다. `collision.ts`는 계속 검지 선분과 방울의 터짐 충돌만 담당한다. 시간이 지나도 방울 크기·투명도·수명은 유지되며 기본 한도 40개에는 성장 중인 방울의 자리도 포함한다. 빈 자리가 생기면 다시 생성할 수 있다.

홈 화면의 `LandingBubbles`는 물리 시뮬레이션이 아니다. 다섯 개의 고정 앵커에 대해 x축 ±15px, y축 ±23px의 작은 사인 오프셋만 적용하며 경계·속도 적분·분리 처리가 없다. 카메라 화면은 생성 위치를 초기 조건으로 사용하고 독립 조향과 경계·분리 물리를 계속 적분한다. 홈의 안정된 화면 균형은 참고하되 앵커 배치를 복제하지 않는다.

| 상황 | 시각 효과 |
|---|---|
| 생성 및 성장 | 손가락 사이에서 시작하고 얇은 막의 무지갯빛 변화 |
| 분리 | 같은 재질·크기·회전 자세를 유지하며 떠다니기 시작 |
| 이동 | 천천히 상하좌우 이동하며 경계에서 방향 변경 |
| 주변 손 움직임 | 가까운 비눗방울이 약간 밀림 (핵심 완료 후 추가) |
| 터짐 | 약 320ms 동안 막 조각이 수축하고 작은 투명 물방울이 흩어짐 |

### 충돌

검지 끝 좌표 `p`, 비눗방울 중심 `c`, 반지름 `r`에 대해 다음 조건을 사용한다.

$$\|p-c\|\leq r$$

검지만 펼친 경우에 활성화하고 생성 중인 비눗방울은 제외한다. 빠른 손동작으로 객체를 통과하는 문제는 이전 프레임~현재 프레임 검지 좌표 선분에 대한 충돌 검사로 보완한다.

## 7. 사진 및 영상 저장

- 최종 합성 Canvas의 현재 프레임을 `toBlob('image/jpeg', ...)`로 변환한다.
- `captureStream()`과 `MediaRecorder`로 최종 Canvas의 영상을 녹화한다. `MediaRecorder.isTypeSupported()`로 지원 포맷을 확인하고 MP4 또는 WebM으로 다운로드한다.
- UI는 Canvas 외부 DOM 요소로 배치해 저장 결과물에서 제외한다. T16의 날짜는 HTML 미리보기를 제거하고 Rokkitt 로드 완료 후 출력 Canvas에 합성한다. 캡처 전 서체 준비를 확인하고 실패를 안내한다. 가이드 상태는 카메라 조작 컴포넌트가 소유하며 카메라와 추론 효과의 의존성과 독립적이다.
- 현재 보이는 크롭을 그대로 저장하는 WYSIWYG 방식. 4:3 강제하지 않음.
- 마이크 접근을 요청하지 않는다. 합성 효과음은 출력 Canvas의 MediaRecorder 트랙과 연결하지 않아 저장 영상은 무음이다.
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

### Phase 3-C 출력 수명주기

`useCapture.ts`는 출력 Canvas를 직접 JPEG 또는 무음 `captureStream(30)`으로 전달한다. MediaRecorder 형식은 `isTypeSupported` 결과로 선택하고 마지막 `dataavailable` 이후 Blob의 형식과 확장자를 맞춘다. 준비·녹화·저장·오류 상태와 중복 입력을 관리한다. 30초 또는 출력 해상도 변경 시 자동 종료하고, 카메라 종료 버튼은 녹화 완료를 기다린다. 트랙 종료 시 기존 영상의 저장을 시도하며 unmount/pagehide에서는 캡처 트랙을 정리한다. 카메라 트랙은 캡처 정리에서 중지하지 않는다. 설정 변경은 기존 렌더 루프를 통해 다음 프레임에 반영된다.

### Phase 3-D 상호작용

`SoundEffects`는 카메라 화면 생명주기 안에서 AudioContext를 소유하고 사용자 입력 후 재개한다. 네 가지 짧은 음형은 oscillator/gain envelope로 생성하며 AudioContext 오류는 무시해 카메라를 유지한다. 팝은 100ms 재생 간격을 둔다. 키보드 이벤트는 CameraControls 한 곳에서 관리하고 조합키·IME·반복 입력·편집/버튼 대상은 제외한다. 전체 화면 상태는 `fullscreenchange`에서 동기화하며 API 오류는 인라인 안내로 표시한다. UI 자동 숨김은 UI 조작 계층에만 두며 렌더/추론 루프와 출력 Canvas를 수정하지 않는다.
