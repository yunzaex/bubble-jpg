# bubble.jpg — 서비스 디자인 및 개발 설계서 v1.0

> make a circle. blow a bubble. pop it.

2000년대 디지털카메라의 감성과 실제 비눗방울의 질감을 결합한, 손과 입 모양으로 즐기는 인터랙티브 웹캠 사이트

## Phase 0 실행

Node.js 20.x(20.19 이상) 또는 22.12 이상에서 실행한다.

```bash
npm ci
npm run dev
```

브라우저에서 Vite가 출력한 localhost 주소를 열고 **Enable camera**를 누른다. 미리보기를 클릭하거나 탭하면 해당 위치에 비눗방울이 생긴다. 키보드로 미리보기에 포커스를 맞춘 뒤 Enter 또는 Space를 누르면 중앙에 생긴다. 우측 상단 버튼으로 카메라를 끌 수 있다. 카메라 API를 사용하려면 localhost 또는 HTTPS가 필요하다.

### 디버그 모드

개발 서버에서 렌더링 FPS, 손·얼굴 모델 쌍의 처리 FPS·평균 처리 시간, 검출 수와 랜드마크를 보려면 주소에 `?debug=true`를 붙이고 **Enable camera**를 누른다. 기본 주소는 `http://localhost:5173/?debug=true`이며, 개발 서버가 다른 포트를 표시하면 해당 포트를 사용한다. 기본 주소에 쿼리 없이 접속하면 디버그 정보가 숨겨진다. 손·얼굴 추론과 랜드마크 추출은 두 모드에서 모두 실행된다.

배포 빌드는 `npm run build`로 만들고 `npm run preview`로 확인한다. 배포 빌드에서는 `?debug=true`를 붙여도 디버그 정보가 표시되지 않는다.

### 구현 구조와 기준

| 경로 | 역할 |
|---|---|
| `src/app/` | 카메라 권한 안내, 오류 및 재시도, 디버그 패널 연결 |
| `src/features/camera/` | 카메라 스트림 생명주기, 중앙 크롭·좌우 반전 좌표 |
| `src/features/bubbles/` | 개체별 반경·회전·속도·흐림 및 이동·수명 |
| `src/features/tracking/` | MediaPipe 모델 초기화 및 동일 프레임 손·얼굴 추론 |
| `src/engine/` | 카메라·비눗방울 Canvas 2D 합성 및 재질 렌더러 |

- 앞쪽 카메라와 1280 × 720을 우선 요청한다. 실제 해상도는 기기가 협상한다. 마이크 권한은 요청하지 않는다.
- Canvas에 카메라와 비눗방울을 합성한다. 투명한 중심과 위치별 박막 색·반사광을 계산한 재질을 캐시하고, 물리와 렌더러를 분리했다. 반사광은 고정된 조명을 근사하며 실제 주변 환경의 반사나 배경 굴절은 구현 범위 밖이다.
- 두 CPU 모델을 초기화한 다음, 긴 변을 640px 이하로 축소한 동일 프레임을 손·얼굴 순서로 처리한다. 초기 추론 간격은 약 15회/초로 설정했다. 추론과 화면 렌더링은 별도 콜백을 쓰며 메인 스레드를 공유한다.
- WASM은 설치된 MediaPipe 패키지에서 제공하고, 모델 파일 2개만 Google의 고정 버전 URL에서 다운로드한다. 영상과 랜드마크는 브라우저 안에서 처리한다. 모델을 받지 못하면 카메라와 비눗방울은 계속 사용할 수 있으며 추론을 다시 시도할 수 있다.
- Phase 0에서 입력은 클릭·탭·키보드로 검증한다. 손·입 제스처, 터뜨리기, 촬영·녹화는 이후 단계에 해당한다.

### 검증 명령

```bash
npm run typecheck
npm run lint
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

설치된 Google Chrome을 사용하려면 `E2E_BROWSER_CHANNEL=chrome npm run test:e2e`를 실행한다. 기본 E2E는 카메라 권한 거절, 세로 화면의 크롭·반전, 모델 로딩 실패 후 비눗방울 생성, 카메라 트랙 해제를 검사한다.

실제 모델의 동시 검출 E2E에는 공개 [손 샘플](https://storage.googleapis.com/mediapipe-tasks/hand_landmarker/woman_hands.jpg)과 [얼굴 샘플](https://storage.googleapis.com/mediapipe-assets/portrait.jpg)을 합친 Y4M 영상이 필요하다. 이 테스트는 개발 모드의 디버그 표시 및 숨김 상태의 랜드마크 추출과 배포 빌드의 디버그 미표시를 확인한다. 샘플은 임시 폴더에 받고 저장소에는 포함하지 않는다.

```bash
fixture_dir="$(mktemp -d)"
curl -fL https://storage.googleapis.com/mediapipe-tasks/hand_landmarker/woman_hands.jpg -o "$fixture_dir/hands.jpg"
curl -fL https://storage.googleapis.com/mediapipe-assets/portrait.jpg -o "$fixture_dir/face.jpg"
ffmpeg -loop 1 -i "$fixture_dir/hands.jpg" -loop 1 -i "$fixture_dir/face.jpg" \
  -filter_complex '[0:v]scale=-2:360,pad=320:360:(ow-iw)/2:0:color=#202020,setsar=1[left];[1:v]scale=-2:360,pad=320:360:(ow-iw)/2:0:color=#808080,setsar=1[right];[left][right]hstack' \
  -t 1 -r 30 -pix_fmt yuv420p "$fixture_dir/phase0.y4m"
E2E_BROWSER_CHANNEL=chrome E2E_CAMERA_FIXTURE="$fixture_dir/phase0.y4m" npm run test:e2e
```

실기기에서 남은 확인 항목과 완료 상태는 [TASKS.md](docs/TASKS.md)에 기록한다.

## 문서 구성

| 문서 | 내용 |
|---|---|
| [PRD.md](docs/PRD.md) | 서비스 정의, 레퍼런스, 핵심 경험, 기능 요구사항 및 범위 |
| [DESIGN.md](docs/DESIGN.md) | Figma 구성, 무드보드, 디자인 토큰, 타이포그래피, 13개 화면 상태 및 UI 명세 |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | 기술 스택, 시스템 구조, 폴더 구조, 상태·데이터 모델, 제스처 및 물리 로직 |
| [RENDERING.md](docs/RENDERING.md) | 비눗방울 재질, Canvas/WebGL, GLSL, 디카 필터, 영상 합성 |
| [TASKS.md](docs/TASKS.md) | Phase 0~4 개발 태스크, 선행관계, 브랜치 및 초기 설정 |
| [QUALITY.md](docs/QUALITY.md) | 품질 목표, 인수 테스트, 오류·호환성 및 사용자 테스트 |
| [AGENTS.md](AGENTS.md) | Codex가 작업 중 준수할 프로젝트 지침 |
| [CODEX_PHASE0.md](docs/CODEX_PHASE0.md) | Codex에 전달할 첫 번째 기술 검증 프롬프트 |
| [VELOG.md](docs/VELOG.md) | 기술 블로그 및 포트폴리오 기록 계획 |

## 읽는 순서

1. PRD → DESIGN: 서비스의 목적과 시각적 방향 이해
2. ARCHITECTURE → RENDERING: 기술 구현 설계 이해
3. TASKS → QUALITY: 구현 순서와 완료 기준 확인
4. AGENTS 및 CODEX_PHASE0: 개발 착수

## 문서 반영 기준

- 도식·인터랙티브 시뮬레이션은 Markdown에서 재현할 수 있도록 표, 텍스트, Mermaid 개념도로 옮겼다.
- 프로젝트명은 사용자가 폰트만 수정하도록 요청했으므로 기존 `bubble.jpg`(가칭)를 유지한다. 마지막 대화에서 제안한 `BubbleCam`은 이름 후보이며 확정하지 않는다.
- 수치(제스처 임계값, 필터 파라미터, FPS, 녹화 길이 등)는 초기 설계값 또는 검증 목표이며 실제 성능 측정값이 아니다.
- 핀터레스트 원본 사진은 재배포하지 않고 사용자가 제공한 이미지들의 공통 특징 및 무드보드 분류만 기재하였다.
