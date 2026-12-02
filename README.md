# bubble.jpg

> make a circle. blow a bubble. pop it.

**bubble.jpg**는 2000년대 디지털카메라의 분위기와 비눗방울의 빛 반사를 웹캠에 겹쳐 보는 인터랙티브 웹 경험입니다. 손으로 원을 만들고 입술을 오므려 방울을 키운 뒤 검지로 터뜨릴 수 있습니다. 사진과 영상은 브라우저에서 만들어 기기에 저장합니다.

## 서비스

- 배포 링크: 준비 중 (Vercel 배포 후 추가)
- 대표 화면: 배포 후 실제 서비스 화면을 추가할 예정입니다. 현재 저장소에는 개발용·개인정보 포함 스크린샷을 두지 않습니다.
- 제작: [yunzaex](https://github.com/yunzaex)

## 사용법

1. **Enable camera**를 누르고 브라우저에서 카메라 사용을 허용합니다. 서비스는 마이크를 요청하지 않습니다.
2. 엄지와 검지로 원을 만들고 입술을 오므려 원을 입 가까이 가져갑니다. 방울이 자랍니다.
3. 입 모양을 풀거나 원을 풀거나 손을 멀리하면 방울이 분리됩니다. 원을 유지하면 다음 방울을 만들 수 있습니다.
4. 검지만 펴서 떠 있는 방울을 가로지르면 터집니다. 카메라 없이 클릭하거나 탭해 방울을 만들 수도 있습니다.
5. **Settings**에서 Night Flash, Daydream, Faded Memory, Original, Grain, 날짜, 좌우 반전, 효과음을 조정합니다. 셔터는 JPEG를, 녹화 버튼은 지원되는 MP4 또는 WebM을 내려받습니다. 영상에는 효과음이 들어가지 않습니다.

| 키 | 동작 |
|---|---|
| Space | 사진 촬영 |
| R | 녹화 시작 또는 종료 |
| F | 전체 화면 |
| H | 컨트롤 숨김 또는 복원 |
| G | 제스처 가이드 |
| S | 설정 |
| Esc | 열린 패널 닫기 |

키보드 단축키는 입력 필드나 버튼에 포커스가 있을 때, 조합키 또는 IME 입력 중에는 실행되지 않습니다. 조작 UI는 준비된 뒤 3초 동안 입력이 없으면 숨고, 포인터·터치·키보드 입력으로 돌아옵니다.

## 로컬 개발

Node.js 20.19 이상(20.x) 또는 22.12 이상이 필요합니다.

```bash
npm ci
npm run dev
```

배포 빌드와 로컬 미리보기:

```bash
npm run build
npm run preview
```

### 개발 진단과 테스트

- `/?debug=true`: 렌더 FPS, 손·얼굴 추론 지표, 제스처 판정, 진단 로그
- `/?debug=true&filterLab=true`: 현재 카메라 세션에서만 쓰는 Filter Lab
- `/?debug=true&renderLab=true`: 카메라 없는 WebGL2·Canvas 2D 재질 비교
- `npm run report:bubble-motion`: 시드 고정 부유 물리 비교 자료 재생성
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e`: 정적 검사, 단위 테스트, Playwright E2E

E2E 기본 실행은 카메라 권한·UI·합성 랜드마크 흐름을 검사합니다. 실제 MediaPipe 모델과 production preview가 필요한 네 시나리오에는 임시 Y4M 픽스처가 필요합니다. 공개 샘플 이미지로 픽스처를 만드는 전체 절차는 [docs/QUALITY.md](docs/QUALITY.md)에 있습니다. 테스트 영상은 저장소에 추가하지 않습니다.

## 구현 개요

- **UI:** React + TypeScript. 카메라 화면과 도구 UI는 실시간 렌더링 루프와 분리합니다.
- **추적:** MediaPipe Tasks Vision Hand Landmarker와 Face Landmarker를 브라우저에서 실행합니다. 입술 모양 기반 입력이며 실제 바람을 감지하지 않습니다.
- **렌더링:** 카메라와 방울을 합성한 뒤 필터와 그레인을 적용하고 날짜를 최종 Canvas에 그립니다. WebGL2/GLSL 방울 렌더러가 기본이며 초기화 실패나 컨텍스트 손실 시 Canvas 2D로 전환합니다. 랜드마크와 디버그 정보는 별도 오버레이입니다.
- **저장:** JPEG와 무음 영상은 최종 합성 Canvas에서 생성합니다. 영상은 브라우저의 지원 MIME 형식에 맞춰 MP4 또는 WebM으로 저장합니다. 출력 해상도는 화면 크롭과 DPR(최대 3)을 따릅니다.
- **설정:** 필터, 그레인, 날짜, 미러, 효과음 등 다섯 값만 `bubble-jpg-settings-v1`에 저장합니다.

## 개인정보

웹캠 프레임, 손·얼굴 랜드마크, 사진, 영상은 브라우저 안에서 처리하며 앱 서버로 업로드하지 않습니다. 카메라 사용은 HTTPS 또는 localhost가 필요합니다. MediaPipe WASM과 웹폰트는 Vite 빌드에 포함되어 서비스 도메인에서 내려받고, 손·얼굴 모델 파일은 MediaPipe의 고정 Google Cloud Storage URL에서 브라우저가 가져옵니다. 이는 사용자 웹캠·촬영 데이터 업로드와는 별개입니다. 설정 이외의 사용자 데이터는 저장하지 않습니다. 사진·영상 파일은 브라우저 다운로드 기능을 통해 기기에 저장합니다.

## 브라우저 지원 및 알려진 제한

Chrome과 Safari를 우선 대상으로 합니다. 현재 기록된 자동 브라우저 검증은 Chrome 중심이며, Safari 및 실제 물리 웹캠의 전체 통합·성능 검증은 아직 끝나지 않았습니다. 지원되지 않는 환경에서는 녹화가 제공되지 않을 수 있습니다. WebGL2를 사용할 수 없으면 Canvas 2D로 대체합니다. 날짜 폰트를 불러오지 못하면 날짜가 표시되지 않으며, 날짜가 켜진 사진·영상 저장은 폰트 준비 실패 시 중단될 수 있습니다. 녹화는 최대 30초이며 화면 크기나 DPR 변경 시 종료됩니다. 실제 디스크 저장 완료 여부는 웹 앱에서 확인할 수 없습니다.

개발용 HUD, Filter Lab, Renderer Lab 및 진단 패널은 프로덕션 빌드에 포함되지 않도록 개발 모드로 제한되어 있습니다.

## Vercel 배포 준비

현재 배포 URL은 아직 없습니다. Vercel에서 Git 저장소를 연결한 뒤 Framework Preset을 **Vite**, Build Command를 `npm run build`, Output Directory를 `dist`로 설정하고 Node.js 20.19+ 또는 22.12+를 선택합니다. 별도 환경변수나 `vercel.json`은 필요하지 않습니다. preview URL은 HTTPS여야 카메라 권한을 사용할 수 있습니다.

배포 URL이 정해지면 이 README의 배포 링크와 `index.html`의 `og:image`·`twitter:image`를 공개 절대 HTTPS URL로 갱신하고 `og:url`/canonical을 설정합니다. Vercel production preview에서 전체 기능 및 공유 이미지가 외부에서 열리는지 확인한 뒤 공개합니다. 자세한 검증 한계는 [docs/QUALITY.md](docs/QUALITY.md)를 참고하세요.

## 기술 및 자산 출처

- [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) (Apache-2.0) — 브라우저 손·얼굴 추적. 모델은 Google Cloud Storage에서 로드됩니다.
- [React](https://github.com/facebook/react) (MIT), [Vite](https://github.com/vitejs/vite) (MIT), [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) (MIT), [Lucide](https://github.com/lucide-icons/lucide) (ISC) — 앱, 빌드·스타일, 아이콘.
- [Inter](https://github.com/rsms/inter), [Fascinate](https://fonts.google.com/specimen/Fascinate), [Rokkitt](https://fonts.google.com/specimen/Rokkitt), [Pretendard](https://github.com/orioncactus/pretendard) (각 OFL-1.1) — 인터페이스 및 브랜드 서체.
- `public/og-bubble.jpg`는 이 프로젝트를 위해 생성한 비눗방울 브랜드 이미지이며 실제 웹캠 이미지를 포함하지 않습니다. 파비콘은 저장소에서 만든 SVG입니다.

저장소의 구체적인 의존성 버전과 라이선스 메타데이터는 `package-lock.json` 및 각 패키지 배포 정보를 참조하세요.

## 문서

- [제품 요구사항](docs/PRD.md) · [디자인 시스템](docs/DESIGN.md) · [아키텍처](docs/ARCHITECTURE.md)
- [렌더링](docs/RENDERING.md) · [품질 기준과 테스트 절차](docs/QUALITY.md) · [개발 태스크 및 상태](docs/TASKS.md)
