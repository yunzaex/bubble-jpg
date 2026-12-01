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

디버그 패널에는 `Gesture` 상태, `Mouth held` 시간, 손별 `Circle`·`Index only`와 판정 수치가 표시된다. `Tip`은 손 크기로 정규화한 엄지·검지 끝 거리, `Gap`은 두 손가락의 원 내부 간격을 추정한 값이다. `Index PIP/DIP`는 검지 관절 각도, `Fold`는 나머지 세 손가락의 최대 PIP 각도, `Thumb`은 엄지가 접힌 정도를 판정하는 거리다. `H/W`는 입술 벌어진 높이와 입너비의 비율이며, `Pucker`와 `Funnel`은 모델 점수다. `*`는 상태 머신이 추적 중인 손이다.

`Near`는 근접 판정, `Distance`는 얼굴 너비로 나눈 입술·원 중심 거리, `Valid growth`는 세 성장 조건이 확인된 시간이다. `Film`은 비누막 표시 여부, `Initial radius`와 `Growth`는 초기·현재 반지름, `Floating`은 떠다니는 방울 개수다. `Anchor`와 `Last hit`은 미리보기 왼쪽 위를 기준으로 한 생성·충돌 좌표다. 값이 없으면 `—`로 표시한다.

얼굴 앞에서 막을 확인할 때는 `Hands` → `Circle` → `Film hand` → `Anchor`·`Film` 순서로 본다. `Hands 0`은 손 미검출, 손이 있는데 `Circle no`는 원 판정 미충족이다. `Film outline narrow`는 인식된 원의 화면 투영이 거의 선일 때 얇은 대체 윤곽을 표시한다는 뜻이다.

배포 빌드는 `npm run build`로 만들고 `npm run preview`로 확인한다. 배포 빌드에서는 `?debug=true`를 붙여도 디버그 정보가 표시되지 않는다.

### 진입 화면과 카메라 UI

첫 화면에서 단색 제스처 그림과 카메라 개인정보 안내를 확인하고 **Enable camera**를 누른다. 브라우저 권한 대기와 제스처 모델 준비에 별도 문구를 표시한다. 카메라 권한 및 장치 문제가 해소되면 **Try again**을, 추론 모델만 실패하면 카메라를 유지한 채 **Retry tracking**을 사용한다.

카메라에서는 우측 상단 **Gesture guide**에서 원 만들기·불기·분리·터뜨리기를 다시 볼 수 있다. X, Esc 또는 팝오버 바깥을 눌러 닫는다. 하단에는 실제 적용 중인 필터와 활성 설정 버튼, 셔터·녹화 버튼이 있다. 날짜는 최종 Canvas에 표시된다. 최초 기본 필터는 Night Flash이며 이후에는 저장된 설정으로 시작한다.

### 사진과 녹화 · Phase 3-C

셔터는 최종 Canvas를 JPEG 품질 0.92로 다운로드한다. 녹화는 같은 Canvas를 오디오 없이 최대 30초, 30fps 목표로 캡처한다. 지원 여부를 실행 시 확인하고 MP4 또는 WebM을 선택한다. 파일명은 로컬 시작 시각의 `bubble-jpg_YYYYMMDD_HHmmss`와 실제 형식 확장자를 사용한다. 다운로드 시작은 안내하지만 디스크 저장 완료는 확인할 수 없다. 녹화 중 사진과 설정 변경이 가능하다. 화면 크기 또는 DPR 변경으로 Canvas 해상도가 바뀌면 녹화를 종료하고 그때까지의 영상을 다운로드한다. 출력은 화면 크롭과 최대 DPR 3을 따른다. 720p는 목표이며 고정 출력 해상도가 아니다.

날짜가 켜져 있으면 Rokkitt 500을 최대 2.5초 기다린다. 준비되지 않으면 캡처를 중단하고 재시도 또는 날짜 끄기를 안내한다. REC와 컨트롤, 플래시와 디버그는 출력에 포함되지 않는다. 지원하지 않는 브라우저에서도 사진과 카메라는 사용할 수 있다. 브라우저와 물리 웹캠에서의 확인은 아래 체크리스트에 남아 있다.

### Settings · Phase 3-B / T16

좌측 하단 **Settings**에서 네 필터, Grain, Date stamp, Mirror camera를 즉시 변경한다. X, 바깥 클릭, Esc로 닫으며 Tab/Shift+Tab은 패널 안에서 순환하고 닫으면 설정 버튼으로 포커스가 돌아간다. 작은 창에서는 패널 안을 스크롤한다. 패널·바깥 닫기 조작은 클릭 방울을 생성하지 않는다.

- 기본값: Night Flash / Grain 45% / Date stamp ON / Mirror camera ON / Sound effects ON.
- 프리셋 선택마다 Grain은 Night Flash 45%, Daydream 70%, Faded Memory 75%, Original 0%로 바뀐다. 이후 0–100% 조절할 수 있다. Original은 전체 후처리를 우회하고 슬라이더를 비활성화한다. 확정된 색 보정 파라미터는 변경하지 않는다.
- 날짜는 로컬 `YYYY/MM/DD`, Rokkitt 500, `#E6A34A`로 후처리 **뒤** 최종 Canvas에 합성한다. HTML 날짜는 제거했다. 서체가 로드되기 전에는 대체 서체를 그리지 않으며, 로드가 완료되면 표시한다. 폰트 다운로드 실패 시 날짜가 나타나지 않을 수 있다. 날짜가 켜진 캡처는 서체를 최대 2.5초 기다리고 준비하지 못하면 안내한다.
- Mirror는 카메라와 랜드마크·막·성장·충돌·디버그에 같은 크롭·반전을 적용한다. 떠다니는 방울·터짐은 화면 좌표와 속도를 유지한다. 손에 붙은 방울은 같은 객체·반지름·성장 상태로 반전된 손을 따라간다. 전환 전 검지 선분은 충돌에 재사용하지 않는다.
- Sound effects는 T19 준비용 값만 보존한다. `Coming soon`과 비활성 스위치를 표시하며 아직 소리를 재생하지 않는다.
- **Reset to default**는 모든 설정을 복원한다. 검증한 다섯 설정만 `bubble-jpg-settings-v1`에 저장하며 카메라 종료·재진입·새로고침 후 복원한다. 잘못된 필드에는 기본값을, 유한한 범위 밖 Grain에는 0–1 제한을 적용한다. JSON 손상·저장소 접근 실패 시 기본값으로 계속 사용한다. 저장 불가 환경에서는 현재 방문 동안만 유지한다. 영상·랜드마크·권한·진단은 저장하지 않는다.

Chrome 자동화는 합성 카메라·랜드마크로 동작과 출력 포함을 검사한다. 실제 Chrome·Safari의 웹캠 가독성·자연스러운 반전 제스처와 날짜 서체는 수동 확인이 남아 있다. 효과음·자동 숨김·전체 화면 기능은 후속 범위다.

### 비눗방울 렌더러와 개발용 비교

실제 웹캠에서 두 렌더러를 비교한 사용자 피드백을 바탕으로 WebGL2/GLSL을 기본으로 채택했다. 출력 픽셀마다 재질을 계산해 큰 방울의 외곽과 반사광을 표현한다. WebGL2 초기화에 실패하거나 컨텍스트가 손실되면 Canvas 2D가 같은 방울과 카메라를 이어서 그린다. 브라우저가 컨텍스트를 복구하면 자원을 재생성하고, 개발 화면에서 Canvas 2D를 직접 선택한 경우에는 해당 선택을 유지한다.

- 카메라 없이 비교하려면 개발 주소에 `?debug=true&renderLab=true`를 붙인다. 두 화면은 같은 재질 번호, 반지름, 회전, 배경을 사용하며 Canvas 내부 해상도는 DPR 2로 고정한다. **Radius**로 10–80 CSS px을 비교하고 **Loop growth**로 10px부터 선택한 크기까지 4초 동안 성장시키는 비교를 반복한다. **Material**과 **Background**로 재질 0–7과 밝고 어두운 배경을 바꿀 수 있다. 원본 픽셀을 비교할 때는 화면 DPR 2, 브라우저 배율 100%를 사용한다.
- 웹캠에서 비교하려면 `?debug=true`에서 **Enable camera**를 누르고 기본 **No focus blur**를 사용한다. 클릭 또는 제스처로 만든 방울을 보면서 **Use Canvas 2D / Use WebGL2**를 번갈아 누른다. 같은 카메라 스트림과 방울이 유지된다. 80px 가까이 성장시키면서 외곽, 얇은 반사광, 내부의 창 반사를 각각 확인한다. 방울 40개를 채워 같은 화면의 **Render FPS**도 비교할 수 있다.
- WebGL2는 기본 초점 흐림을 사용하지 않는다. 개발용 Canvas 2D를 선택하면 **Bubble quality**로 레거시 흐림과 고정 재질을 비교할 수 있다. 진단 JSON에는 렌더러 전환과 복구가 `renderer` 이벤트에, WebGL2 화면의 방울 재질과 출력 크기가 `appearance` 이벤트에 기록된다.

### Filter Lab

개발 서버의 `/?debug=true&filterLab=true`에서 **Enable camera**를 누른다. `?debug=true`에서도 접혀 있는 **Filter Lab**을 열 수 있다. 일반 개발 화면과 배포 화면은 저장된 서비스 설정으로 시작하며 최초 기본값은 Night Flash다. Filter Lab 조정은 현재 카메라 세션의 임시 미리보기로만 적용하고 localStorage에 저장하지 않는다. 일반 설정을 조작하면 임시 조정·Original 비교를 해제하고 서비스 프리셋을 적용한다.

1. **Preset**에서 Night Flash, Daydream, Faded Memory, Original을 고른다. **Compare Original**과 **Show current filter**를 눌러 같은 카메라와 방울을 보며 원본과 조정값을 번갈아 비교한다.
2. 노출(EV), 대비, 채도, 색온도, 블랙 포인트, 하이라이트, 톤 커브, 비네팅을 조정한다. **Grain**은 프리셋 선택 시 Night Flash 0.45, Daydream 0.70, Faded Memory 0.75, Original 0.00으로 설정된다. 선택 후 슬라이더로 조정하거나 **Disable grain**으로 끌 수 있다. **Reset preset**은 선택한 프리셋의 확정값 전체를 복원한다. Original은 그레인을 포함한 후처리 전체를 우회한다.
3. **Download filter JSON**으로 현재 설정만 저장한다. HUD에서 합성 FPS·추론 FPS·적용 DPR·후처리 경로를 확인한다. **Use Canvas 2D**로 방울 렌더러를 바꿔도 같은 GPU 필터를 적용한다. GPU 후처리가 불가능하면 Canvas 2D로 근사하고 HUD에 경로를 표시한다.

카메라와 방울·터짐을 먼저 합성하고 최종 Canvas에 필터 결과를 그린다. 개발용 랜드마크와 기준점은 별도 오버레이에 표시된다. 사용자가 실제 웹캠으로 Filter Lab의 색감과 그레인을 조정해 내보낸 JSON 수치를 최종 프리셋으로 적용했다. [필터 명세](docs/RENDERING.md)

### 실기기 판정 로그 수집

1. 개발 서버에서 `?debug=true`로 접속해 **Enable camera**를 누른다. **Diagnostics**의 **Start recording**을 누르면 현재 버전의 판정이 기록된다. 패널에는 현재 막·성장의 표시 또는 차단 이유와 최근 상태 전환이 보인다. 제목을 누르면 패널을 접을 수 있다.
2. **No focus blur (default)**로 시작한다. 입을 편하게 둔 채 원만 만들기, 대화하면서 원 유지하기, 원을 먼저 만든 뒤 불기, 입을 먼저 오므린 뒤 원을 가까이 가져가기, 얼굴 앞에서 원 만들고 가렸다가 복구하기, 원을 유지한 반복 생성을 각각 시험한다.
3. 문제가 보이면 **Mark (M)**을 누르거나 키보드에서 **M**을 누른다. 마커마다 앞 10초와 뒤 10초를 보존한다. 뒤쪽 기록을 확보하려면 **Capturing next …**가 끝날 때까지 기록을 유지한다. 최근 기록은 약 20초의 순환 구간을 유지하며 마커 구간은 최대 12개까지 별도로 보존한다.
4. 레거시 초점을 비교할 때는 **Use Canvas 2D**를 선택하고 이미 떠다니는 방울을 보며 **Original random (legacy)**와 **Fixed material and focus**를 차례로 선택한 뒤 **No focus blur (default)**로 돌아간다. 레거시 모드는 이전 256px 텍스처와 무작위 초점 흐림을 사용한다. 고정 모드는 재질 번호 0과 초점 계수 0.5를 적용한다. 표시용 설정은 같은 방울에도 즉시 적용된다. FPS 아래에서 Canvas 내부 크기, CSS 크기, 적용 DPR과 화면 DPR을 확인할 수 있다. 큰 방울에 계단 현상이 보이면 기본 모드로 문제 장면을 기록하고 마커를 남긴다. JSON의 appearance 이벤트에 적용 DPR, 화면 DPR, Canvas 크기, 원본 텍스처 폭과 방울 스프라이트 출력 크기가 남는다.
5. **Stop recording → Download JSON**을 눌러 `bubble-jpg-diagnostics.json`을 저장한다. 카메라를 꺼도 같은 페이지에서 기록을 내려받을 수 있다. **Reset log**는 기록과 마커를 지우며, 기록 중에 누르면 새 기록이 바로 시작된다. 페이지를 새로고침하거나 닫기 전에 파일을 먼저 저장한다.

JSON의 `atMs`는 이 페이지의 진단 시작 기준 상대 시간이다. 순환 구간과 마커 구간이 겹치는 이벤트는 한 번만 기록한다. 영상, 사진, 얼굴 이미지, 원본 랜드마크 좌표는 저장하지 않으며 파일을 외부 서버로 보내지 않는다.

### 웹캠 제스처 확인

진단 기능을 추가한 뒤 사용자는 실제 웹캠에서 비누막 생성, 얼굴 앞 원 인식, 입 모양 인식, 순서 독립 생성, 성장, 반복 생성, 분리와 터뜨리기를 확인했다. Phase 1-B 연결부 재구성은 보류했다. 잠재적 문제와 큰 방울 화질의 실기기 재검증은 [작업 체크리스트](docs/TASKS.md)에 별도로 기록한다.

1. 입을 벌렸다 닫은 뒤 엄지·검지로 원을 만든다. 입에서 떨어져 있어도 비누막이 보이는지 확인한다. 원을 풀면 막만 사라진다.
2. 입을 먼저 오므린 경우와 원을 먼저 만든 경우를 모두 시험한다. 원을 입 근처로 가져가면 `Near yes`와 함께 성장이 시작된다. 입을 미리 오므린 시간은 반지름에 반영되지 않는다. 입을 풀거나, 원을 풀거나, 손을 입에서 멀리하면 방울이 한 번 분리된다.
3. 원을 유지하고 입만 풀었다가 다시 오므린다. 다시 보이는 비누막에서 새 방울이 시작되는지 확인한다. 손이나 입을 잠깐 가리면 `Valid growth`가 멈췄다가 유예 안에 다시 이어지는지 본다.
4. 클릭·탭 방울과 제스처 방울을 밝고 어두운 배경에서 비교한다. 세로·가로 창에서 가장자리 방향 전환을 확인하고, 13초를 넘겨도 크기와 투명도가 유지되는지 본다.
5. 검지만 펴서 방울을 느리게, 이어서 빠르게 가로지른다. 막이 수축하며 작은 물방울이 퍼지는지 확인한다. 가려진 검지가 반대쪽에 다시 나타나면 그 사이 경로는 충돌 검사에서 제외된다. 클릭으로 40개를 채운 뒤 더 만들어도 기존 방울이 남고, 하나를 터뜨리면 다시 만들 수 있는지 확인한다. 기본 주소에서도 같은 동작을 확인한다.

### 구현 구조와 기준

| 경로 | 역할 |
|---|---|
| `src/app/` | 카메라 권한 안내, 오류 및 재시도, 디버그 패널 연결 |
| `src/features/camera/` | 카메라 스트림 생명주기, 중앙 크롭·좌우 반전 좌표 |
| `src/features/bubbles/` | 손에 붙은 막·방울의 성장·분리, 떠다니는 방울의 경계 반응·충돌·생성 한도 |
| `src/features/tracking/` | MediaPipe 모델 초기화 및 동일 프레임 손·얼굴 추론 |
| `src/features/gestures/` | 손·입 자세 판정, 히스테리시스, 유지 시간 및 상태 전환 |
| `src/engine/` | WebGL2 비눗방울, Canvas 2D 대체 방울, 합성·GPU 후처리·디버그 오버레이 |
| `src/features/filters/`, `src/app/FilterLab.tsx` | 프리셋 파라미터와 개발용 실시간 조정 |

- 앞쪽 카메라와 1280 × 720을 우선 요청한다. 실제 해상도는 기기가 협상한다. 마이크 권한은 요청하지 않는다.
- Canvas에 카메라와 비눗방울을 합성한다. 투명한 중심과 위치별 박막 색·반사광을 계산한 재질을 캐시하고, 물리와 렌더러를 분리했다. 반사광은 고정된 조명을 근사하며 실제 주변 환경의 반사나 배경 굴절은 구현 범위 밖이다.
- 두 CPU 모델을 초기화한 다음, 긴 변을 640px 이하로 축소한 동일 프레임을 손·얼굴 순서로 처리한다. 초기 추론 간격은 약 15회/초로 설정했다. 추론과 화면 렌더링은 별도 콜백을 쓰며 메인 스레드를 공유한다.
- WASM은 설치된 MediaPipe 패키지에서 제공하고, 모델 파일 2개만 Google의 고정 버전 URL에서 다운로드한다. 영상과 랜드마크는 브라우저 안에서 처리한다. 모델을 받지 못하면 카메라와 비눗방울은 계속 사용할 수 있으며 추론을 다시 시도할 수 있다.
- Phase 1-A는 손목 위치와 모델의 손 방향 분류로 양손을 연결하고, 손·얼굴 점에 시간 기반 EMA를 적용한다. 판정은 카메라 입력의 가로세로 비율을 보정한 좌표에서 계산하며, 화면에는 카메라와 동일한 크롭과 좌우 반전을 적용한다. 원 150ms, 입 모양 120ms, 추적 손실 유예 200ms, 분리 상태 표시 180ms, 재입력을 위한 중립 입 100ms는 `gestureConfig.ts`의 초기 설정값이다. 실기기 검증 결과에 따라 조정한다.
- 원과 입 모양의 유지 시간은 독립적으로 확인한다. 입술과 손가락 원 중심 사이의 거리는 볼 사이 너비로 정규화하며 진입 0.42, 이탈 0.57을 사용한다. 입 모양 해제는 90ms 동안 확인한다. `BLOWING`에 진입한 뒤 세 조건이 이어진 구간만 성장 시간에 포함하며, 일시 손실에는 기존 200ms 유예를 적용한다.
- 막 크기로 정한 초기 반지름은 10–32 CSS px, 최대 반지름은 80 CSS px이다. 유효 시간 기준 초당 17 CSS px씩 최대 4초간 성장한다. 클릭·제스처 방울은 같은 8가지 WebGL2 재질을 사용한다. 최대 DPR 3으로 카메라와 방울을 최종 Canvas에 합성한다. Canvas 2D 대체 경로는 최대 출력 크기에 따라 재질별 256·384·512px 텍스처를 사용하며 같은 장면에서는 렌더러를 전환해도 캐시를 재사용한다. 떠다니는 방울은 화면 가장자리에서 서서히 방향을 바꾸고 검지로 터뜨릴 때까지 유지된다. 최대 40개에 도달하면 기존 방울을 보존하고 새 생성을 보류한다. 터짐 효과는 320ms다.

### 검증 명령

```bash
npm run typecheck
npm run lint
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

설치된 Google Chrome을 사용하려면 `E2E_BROWSER_CHANNEL=chrome npm run test:e2e`를 실행한다. 기본 E2E는 카메라 권한 거절, 세로 화면의 크롭·반전, 모델 로딩 실패 후 비눗방울 생성, 카메라 트랙 해제를 검사한다. 합성 랜드마크로 제스처 상태 전환, 막·성장 렌더링, 분리와 터짐, 디버그를 끈 상태의 동작도 확인한다.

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
