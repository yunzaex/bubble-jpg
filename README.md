# bubble.jpg — 서비스 디자인 및 개발 설계서 v1.0

> make a circle. blow a bubble. pop it.

2000년대 디지털카메라의 감성과 실제 비눗방울의 질감을 결합한, 손과 입 모양으로 즐기는 인터랙티브 웹캠 사이트

## 실행

Node.js 20.x(20.19 이상) 또는 22.12 이상에서 실행한다.

```bash
npm ci
npm run dev
```

### 디버그 모드

개발 서버에서 렌더링 FPS, 손·얼굴 모델 쌍의 처리 FPS·평균 처리 시간, 검출 수와 랜드마크를 보려면 주소에 `?debug=true`를 붙이고 **Enable camera**를 누른다. 기본 주소는 `http://localhost:5173/?debug=true`이며, 개발 서버가 다른 포트를 표시하면 해당 포트를 사용한다. 기본 주소에 쿼리 없이 접속하면 디버그 정보가 숨겨진다. 손·얼굴 추론과 랜드마크 추출은 두 모드에서 모두 실행된다.

Phase 1-A 디버그 패널에는 `Gesture` 상태, `Mouth held` 시간, 손별 `Circle`·`Index only`와 판정 수치가 표시된다. `Tip`은 손 크기로 정규화한 엄지·검지 끝 거리, `Gap`은 두 손가락의 원 내부 간격을 추정한 값이다. `Index PIP/DIP`는 검지 관절 각도, `Fold`는 나머지 세 손가락의 최대 PIP 각도, `Thumb`은 엄지가 접힌 정도를 판정하는 거리다. `H/W`는 입술 벌어진 높이와 입너비의 비율이며, `Pucker`와 `Funnel`은 모델 점수다. `*`는 상태 머신이 추적 중인 손이고, `—`는 현재 판정에 필요한 랜드마크를 얻지 못했다는 뜻이다.

배포 빌드는 `npm run build`로 만들고 `npm run preview`로 확인한다. 배포 빌드에서는 `?debug=true`를 붙여도 디버그 정보가 표시되지 않는다.

### 웹캠 제스처 확인

1. 손바닥이 보이는 상태에서 엄지·검지 끝을 붙여 손가락 안쪽에 구멍이 있는 원을 만든다. `Circle yes`와 `READY`를 확인한다. 두 끝만 가깝게 붙이는 집기, 손 전체 펼치기, 빠르게 스쳐 가는 원도 비교한다.
2. 원을 유지한 채 입술을 둥글게 살짝 벌린다. `Mouth yes`, `BLOWING`, 증가하는 `Mouth held`를 확인한다. 입을 편하게 풀거나 원을 풀면 `RELEASING`을 거쳐 `IDLE`로 돌아간다. 입 모양이 중립으로 돌아와야 다음 사이클을 시작할 수 있다.
3. 손이나 입을 잠깐 가렸다가 다시 보인다. 짧게 추적이 끊겨도 상태가 유지되며, 얼굴 추적이 끊긴 구간은 `Mouth held`에 포함되지 않는다. 손 추적이 오래 끊기면 준비가 취소되고, 불기 상태에서 손이나 얼굴 추적이 오래 끊기면 사이클이 종료된다.
4. 엄지와 중지·약지·소지를 접고 검지만 펴서 `Index only yes`를 확인한다. 양손, 여러 거리·각도·조명, 세로·가로 미리보기에서도 반복한다. Phase 1-A에서 제스처는 디버그 상태까지 연결되며, 클릭으로 비눗방울을 만드는 동작을 계속 사용할 수 있다.

### 구현 구조와 기준

| 경로 | 역할 |
|---|---|
| `src/app/` | 카메라 권한 안내, 오류 및 재시도, 디버그 패널 연결 |
| `src/features/camera/` | 카메라 스트림 생명주기, 중앙 크롭·좌우 반전 좌표 |
| `src/features/bubbles/` | 개체별 반경·회전·속도·흐림 및 이동·수명 |
| `src/features/tracking/` | MediaPipe 모델 초기화 및 동일 프레임 손·얼굴 추론 |
| `src/features/gestures/` | 손·입 자세 판정, 히스테리시스, 유지 시간 및 상태 전환 |
| `src/engine/` | 카메라·비눗방울 Canvas 2D 합성 및 재질 렌더러 |

- 앞쪽 카메라와 1280 × 720을 우선 요청한다. 실제 해상도는 기기가 협상한다. 마이크 권한은 요청하지 않는다.
- Canvas에 카메라와 비눗방울을 합성한다. 투명한 중심과 위치별 박막 색·반사광을 계산한 재질을 캐시하고, 물리와 렌더러를 분리했다. 반사광은 고정된 조명을 근사하며 실제 주변 환경의 반사나 배경 굴절은 구현 범위 밖이다.
- 두 CPU 모델을 초기화한 다음, 긴 변을 640px 이하로 축소한 동일 프레임을 손·얼굴 순서로 처리한다. 초기 추론 간격은 약 15회/초로 설정했다. 추론과 화면 렌더링은 별도 콜백을 쓰며 메인 스레드를 공유한다.
- WASM은 설치된 MediaPipe 패키지에서 제공하고, 모델 파일 2개만 Google의 고정 버전 URL에서 다운로드한다. 영상과 랜드마크는 브라우저 안에서 처리한다. 모델을 받지 못하면 카메라와 비눗방울은 계속 사용할 수 있으며 추론을 다시 시도할 수 있다.
- Phase 1-A는 손목 위치와 모델의 손 방향 분류로 양손을 연결하고, 손·얼굴 점에 시간 기반 EMA를 적용한다. 판정은 카메라 입력의 가로세로 비율을 보정한 좌표에서 계산하며, 화면에는 카메라와 동일한 크롭과 좌우 반전을 적용한다. 원 150ms, 입 모양 120ms, 추적 손실 유예 200ms, 분리 상태 표시 180ms, 재입력을 위한 중립 입 100ms는 `gestureConfig.ts`의 초기 설정값이다. 실기기 검증 결과에 따라 조정한다.

### 검증 명령

```bash
npm run typecheck
npm run lint
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

설치된 Google Chrome을 사용하려면 `E2E_BROWSER_CHANNEL=chrome npm run test:e2e`를 실행한다. 기본 E2E는 카메라 권한 거절, 세로 화면의 크롭·반전, 모델 로딩 실패 후 비눗방울 생성, 카메라 트랙 해제, 합성 랜드마크 입력의 제스처 상태 전환을 검사한다.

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
| [VELOG.md](docs/VELOG.md) | 기술 블로그 및 포트폴리오 기록 계획 |
