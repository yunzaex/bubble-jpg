# DESIGN — 디자인 명세

## 1. 디자인 시스템

### 1.1 Color

Primitive와 Semantic 두 컬렉션으로 구성한다.

| Primitive | HEX |
|---|---|
| Black | `#101113` |
| Off White | `#F4F3EF` |
| Gray | `#A1A1AA` |
| Recording | `#E05252` |
| Timestamp | `#E6A34A` |

| Semantic | Value |
|---|---|
| `bg/default` | `#101113` |
| `bg/overlay` | `rgba(16,17,19,0.55)` |
| `bg/overlay-strong` | `rgba(16,17,19,0.85)` |
| `bg/control-hover` | `rgba(244,243,239,0.15)` |
| `text/primary` | `#F4F3EF` |
| `text/secondary` | `rgba(244,243,239,0.70)` |
| `text/muted` | `#A1A1AA` |
| `border/default` | `rgba(244,243,239,0.15)` |
| `icon/default` | `#F4F3EF` |
| `status/recording` | `#E05252` |
| `effect/timestamp` | `#E6A34A` |

비눗방울의 무지갯빛은 UI 토큰이 아닌 렌더링 엔진에서 관리한다. 전체 사이트에 무지개 그라데이션이나 글래스모피즘을 적용하지 않는다.

### 1.2 Typography — 최종 수정안

| 역할 | 서체 | 특징 |
|---|---|---|
| Brand / Logo | [Fascinate](https://fonts.google.com/specimen/Fascinate) Regular 400 | 둥글고 두꺼운 글자 형태, 빈티지 잡지·음반 커버 느낌. 브랜드 타이틀에만 사용 |
| Tagline / Timestamp / Recording | [Rokkitt](https://fonts.google.com/specimen/Rokkitt) 400/500 | 타자기·기록물 느낌의 슬랩 세리프, 작은 숫자 가독성 |
| Body / Controls / Guide | [Inter](https://fonts.google.com/specimen/Inter) 400/500 | 현대적이고 담백한 UI |
| Korean fallback | [Pretendard](https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css) | 한국어가 필요할 경우 |

| Text Style | Font | Weight | Size / Line Height (px) |
|---|---|---:|---:|
| `brand/landing` | Fascinate | 400 | 64 / 76 |
| `brand/camera` | Fascinate | 400 | 24 / 32 |
| `display/tagline` | Rokkitt | 400 | 20 / 28 |
| `effect/timestamp` | Rokkitt | 500 | 24 / 28 |
| `heading/guide` | Inter | 500 | 18 / 26 |
| `body/default` | Inter | 400 | 14 / 22 |
| `body/small` | Inter | 400 | 12 / 18 |
| `label/button` | Inter | 500 | 13 / 20 |
| `label/recording` | Rokkitt | 500 | 14 / 20 |
| `caption/default` | Inter | 400 | 11 / 16 |

실제 폰트 로딩 및 카메라 위 가독성은 개발 시 확인한다. 날짜를 Canvas에 그릴 때도 Rokkitt가 실제 로드된 상태인지 확인한다.

#### 타임스탬프 최종 권장 스타일

| 속성 | 값 |
|---|---|
| Font | Rokkitt |
| Weight | Medium 500 |
| Color | `#E6A34A` (Amber) |
| Letter Spacing | `0.02em` |
| Format | `2026/11/27` 예시 (실제 촬영일로 표시) |
| Position | 우측 하단 |
| Default Visibility | ON |

### 1.3 Spacing & Radius

| Token | Value |
|---|---|
| `space/1` | 4px |
| `space/2` | 8px |
| `space/3` | 12px |
| `space/4` | 16px |
| `space/6` | 24px |
| `space/8` | 32px |
| `space/12` | 48px |
| `radius/sm` | 4px |
| `radius/md` | 8px |
| `radius/full` | 999px |

전체 화면 카메라에는 radius를 적용하지 않는다. 둥근 모서리는 버튼과 옵션 패널에만 사용한다.

### 1.4 Icon System

Lucide Icons. 기본 아이콘 20px, 선 굵기 1.5~1.75px, 최소 클릭 영역 40 × 40px.

| Icon | 역할 |
|---|---|
| `camera` | Photo |
| `video` | Video |
| `settings-2` | Options |
| `circle-help` | Guide |
| `maximize` / `minimize` | Fullscreen / Exit full |
| `volume-2` / `volume-x` | Sound / Mute |
| `calendar` | Date |
| `x` | Close |
| `check` | Saved |
| `rotate-ccw` | Reset |
| `flip-horizontal-2` | Mirror |
| `square` | Stop |
| `camera-off` | Camera off |

### 1.5 공통 컴포넌트

| Component | Variants |
|---|---|
| `Button/Primary` | Default, Hover, Disabled, Loading |
| `Button/Icon` | Default, Hover, Active, Disabled |
| `Button/Shutter` | Default, Hover, Capturing |
| `Button/Record` | Idle, Recording, Disabled |
| `Control/Toggle` | On, Off |
| `Control/Slider` | Default, Dragging |
| `Control/FilterOption` | Selected, Unselected |
| `Overlay/Guide` | Open, Closed |
| `Overlay/Settings` | Open, Closed |
| `Feedback/Toast` | Success, Error |
| `Feedback/Loading` | Camera, Model |
| `Feedback/Error` | Permission, Device, Model |

흰색 아이콘에 작은 그림자를 적용하고 필요할 때만 반투명 어두운 배경을 사용해 웹캠 배경에 관계없이 가독성을 유지한다.

## 2. 화면별 명세

### 2.1 Screen 01 — Landing / Default

별도 온보딩 단계 없이 서비스명, 안내, 버튼을 한 화면에 제공한다. 밝은 아이보리 미니멀 랜딩도 후보였으나 어두운 몰입형 랜딩을 추천안으로 채택한다.

```text
┌─────────────────────────────────────────────────────┐
│   ○                                     ○           │
│                                                     │
│                   bubble.jpg                        │
│                                                     │
│                                                     │
│    [손동작]           [입 모양]         [검지]        │
│   make a circle     blow a bubble      pop it       │
│                                                     │
│                 [ enable camera → ]                 │
│          your camera stays on your device.          │
│                                                     │
│                 made by yunzaex                     │
│                                                     │
│                                                     │
└─────────────────────────────────────────────────────┘
```

| 요소 | 상세 명세 |
|---|---|
| Background | `#101113`, 비눗방울이 천천히 이동 |
| Logo | 중앙, `brand/landing` Fascinate Regular 64px |
| Gesture Guide | 3개 제스처 가로 배치, 단색 손동작 일러스트 또는 짧은 반복 애니메이션 |
| CTA | `enable camera`, 높이 48px |
| Privacy Notice | `your camera stays on your device.` |
| Creator Credit | 랜딩 하단 중앙, Inter 12px muted text로 `made by yunzaex` 표시. `yunzaex`는 공개 GitHub 프로필로 연결하고 새 탭·보안 속성을 적용한다. 약 24px 하단 간격을 기준으로 작은 뷰포트에서도 겹치지 않게 배치한다. 카메라 화면과 내보낸 사진·영상에는 표시하지 않는다. |

Phase 3-A에서는 기존 재질의 비눗방울을 랜딩 가장자리에 배치하고 카메라 진입 시 400ms 동안 페이드아웃한다. 로고와 태그라인은 중앙에 두고, 세 개 제스처 그림 아래에 CTA와 개인정보 안내를 배치한다. 가운데 항목에 분리 힌트를 표시하며 동작 감소 설정에서는 방울을 정적으로 그린다.

### 2.2 Screen 02 — 권한 및 로딩

커스텀 권한 팝업이 아니라 브라우저 기본 권한 요청을 사용한다. 페이지 이동 없이 상태 변경.

| 상태 | 타이틀 | 설명 및 액션 |
|---|---|---|
| Permission Pending | `allow camera access` | `Please allow camera access in your browser.` |
| Model Loading | `getting things ready...` | `Preparing gesture detection.`; 로딩 아이콘 |
| Permission Denied | `camera access is off` | `Enable camera access in your browser settings.`; `try again` |
| Load Error | `something didn't load` | `Let's try loading the experience again.`; `retry` |
| Device Error | 카메라 장치 연결 실패 안내 | 연결 여부 확인 및 재시도 (문구는 구현 시 작성) |

### 2.3 Screen 03 — Main Camera

헤더·사이드바·테두리·별도 컨트롤 영역 없음. 전체 화면을 카메라 영상으로 채우고 영상 위에 작은 UI만 배치한다. 우측 하단 장식 문구는 최종 카메라 화면에서 제외한다.

```text
┌─────────────────────────────────────────────────────┐
│ bubble.jpg                               [?] [⛶]   │
│                       ● REC 00:08                  │
│                                                     │
│       ○            실시간 카메라           ○         │
│               ○         ○                          │
│                                     ○               │
│                                                     │
│ [설정]               [셔터] [녹화]        날짜(선택) │
└─────────────────────────────────────────────────────┘
```

| 요소 | 배치 | Size / Margin |
|---|---|---|
| Camera Canvas | 화면 전체 | 100vw × 100dvh |
| Logo | 좌측 상단 | Top 24px, Left 24px; Fascinate 24px |
| Guide Button | 우측 상단 | 40 × 40px |
| Fullscreen Button | Guide 우측 | 40 × 40px |
| Settings Button | 좌측 하단 | Bottom 24px, Left 24px |
| Shutter Button | 하단 중앙 | 56 × 56px |
| Record Button | Shutter 우측 | 40 × 40px |
| Recording Indicator | 상단 중앙 | Rokkitt 14px, 빨간 점 및 시간 |
| Timestamp | 우측 하단 | Rokkitt 24px 기준, 옵션 ON 시 |

#### Phase 3-A 구현 배치

우측 상단에 가이드와 카메라 종료를 두고, 하단 좌측에는 설정과 필터 이름, 중앙에는 56px 셔터, 그 오른쪽에는 40px 녹화 버튼을 둔다. 버튼 배경은 밝은 영상에서도 아이콘을 구별할 수 있도록 어두운 소형 오버레이를 사용한다. 설정·셔터·녹화 버튼을 활성화한다. 녹화 중 셔터는 사용할 수 있다. 좁은 화면에서는 필터 이름을 설정 버튼 위로 이동한다. 우측 하단의 호박색 날짜는 T16에서 출력 Canvas에 연결했으며 HTML 미리보기는 제거했다.

#### 동작 정책

- 마우스 움직임이 3초간 없으면 조작 UI를 부드럽게 숨긴다.
- 포인터 이동, 터치 또는 키보드 포커스로 다시 표시한다. H는 수동 숨김을 전환하며, 다음 사용자 입력으로 다시 표시한다.
- 설정 및 가이드가 열려 있는 동안 자동 숨김 중단.
- 녹화 표시와 녹화 중지 버튼은 항상 유지.
- 영상은 화면을 채우되 비율을 유지하고 필요한 만큼 크롭한다.
- 브라우저 탭·주소 표시줄까지 숨기는 전체 화면은 Fullscreen API로 별도 제공한다.
- 날짜는 조작 UI가 아닌 결과물 합성 레이어에 속한다.

### 2.4 Screen 04 — Gesture Guide

우측 상단 물음표 아이콘에서 팝오버를 열고 닫는다. 최초 진입 안내와 같은 콘텐츠를 재사용하며 인터랙션은 계속 동작한다.

| 순서 | Label | Guide Text |
|---|---|---|
| 1 | make a circle | Touch your thumb and index finger together. |
| 2 | blow a bubble | Hold the circle and round your lips. |
| 3 | let it float | Relax your lips or release your fingers. |
| 4 | pop it | Touch a bubble with your index finger. |

`Space — photo`, `R — record`, `F — fullscreen`, `H — controls`, `G — guide`, `S — settings`, `Esc — close panel` 단축키를 안내한다. 입력·버튼·슬라이더에 포커스가 있거나 조합키 및 IME 입력 중에는 단축키를 가로채지 않는다.

| 속성 | 값 |
|---|---|
| Title | `how to play` |
| Width | 280~320px |
| Padding | 20px |
| Position | Guide 버튼 아래 우측 상단 |
| Background | `bg/overlay-strong` |
| Border Radius | 8px |
| Backdrop Blur | 12px |
| Close | X 버튼, 외부 클릭, ESC |

### 2.5 Screen 05 — Settings

화면 구석의 작은 팝오버. 별도 설정 화면 및 적용 버튼 없음. 설정은 즉시 반영하고 localStorage에 저장한다.

```text
settings                          [닫기]
filter
[ night flash ] [ daydream ] [ faded memory ] [ original ]
grain                         45%
[────────●──────────────]
date stamp                      ON
mirror camera                   ON
sound effects                   ON
[ reset to default ]
```

| 설정 | 기본값 | 동작 |
|---|---|---|
| Filter | Night Flash | 3종 + Original |
| Grain | Night Flash 45%, Daydream 70%, Faded Memory 75%, Original 0% | 프리셋 선택 시 기본값 적용. 선택 후 0~100% 조절. Original은 우회 |
| Date Stamp | ON | 화면·저장 결과물에 날짜 추가 |
| Mirror Camera | ON | 화면과 랜드마크에 일관되게 적용 |
| Sound Effects | ON | 비눗방울 및 셔터 효과음 |
| Reset | - | 모든 기본값 복원 |

T16은 컴팩트한 2열 텍스트 프리셋 버튼을 사용한다. 향후 필터 썸네일을 도입하면 동일한 사진에 각각의 필터를 적용한 비교 이미지로 제작한다. Original 선택 시 필터와 노이즈를 우회한다. Phase 2-B의 Filter Lab은 최종 설정 디자인과 별개인 개발 도구다. 사용자가 실제 웹캠에서 Filter Lab으로 조정해 내보낸 [파라미터](RENDERING.md)를 최종 프리셋에 사용한다.

#### T16 구현 정책

좌측 하단 설정 버튼 위에 최대 320px 패널을 띄운다. 가이드와 동일한 Inter, 8px radius, 20px 가로 여백, 어두운 `bg/overlay-strong`, 12px 배경 흐림과 단색 아이콘을 사용한다. 필터는 2열 40px 버튼으로 표시하고, 그레인은 0–100%로 읽되 내부값은 0–1이다. 적용 버튼 없이 즉시 반영한다. 패널 높이는 현재 뷰포트 안으로 제한하며 내용이 길면 내부 스크롤한다.

네이티브 modal dialog로 배경의 포커스·클릭을 막으며 Tab/Shift+Tab을 패널 안에서 순환한다. X·바깥 클릭·Esc로 닫고 설정 버튼에 포커스를 복귀한다. 가이드를 연 상태에서 설정을 열면 가이드를 닫는다. 카메라와 제스처는 계속 실행한다. 효과음 스위치는 저장된 ON/OFF 값을 즉시 적용한다.

효과음은 Web Audio API oscillator와 gain envelope로 생성한다. pop은 짧은 사인파, 셔터는 짧은 고음과 감쇠음, 녹화 상태음은 서로 다른 2음 패턴을 사용한다. 다운로드 음원과 외부 호출은 없다. 사용자 입력 이후 AudioContext를 재개하고, pop은 100ms 안의 연속 재생을 제한한다. 조정된 envelope peak는 pop 0.0675, 사진 0.0455, 녹화 시작 0.036, 종료 0.030이다. 셔터 안의 두 음이 겹칠 때 단순 합산 peak는 최대 0.091이며, 네 효과 종류가 모두 겹치는 보수적 합산도 0.3 미만으로 디지털 full scale 1.0 아래에 여유를 둔다. 저장 영상에는 오디오 트랙을 추가하지 않는다.

날짜는 화면 우측 하단에 CSS px 기준으로 배치한다. 너비 600px 초과는 24px/우측 24px/아래 기준점 34px, 421–600px는 19px/우측 12px/아래 22px, 420px 이하는 16px/우측 12px/아래 80px로 하단 촬영 버튼과의 겹침을 피한다. 기준점은 Canvas `textBaseline=bottom`이다. 글자 간격은 0.02em으로 직접 배치한다. 카메라 크롭·DPR와 무관하게 같은 CSS 좌표를 사용한다. 날짜는 Rokkitt 500 로드 후에만 표시하며 필터·그레인 이후에 합성해 색과 선명도를 유지한다.

### 2.6 Screen 06 — 촬영 및 녹화 상태

- Photo Captured: 셔터 효과·셔터음 → JPEG 다운로드 → 하단 작은 `photo saved` 피드백. 실제 파일 저장 위치는 브라우저 설정에 따르며, 파일 쓰기 완료를 웹앱에서 확정할 수 없는 경우 다운로드 시작 안내로 표현한다.
- Recording: 상단 중앙 빨간 점 `REC 00:12`, 녹화 버튼은 중지 버튼으로 변환. 녹화 종료 시 포맷 확인 후 다운로드. 별도 갤러리 없음.
- Download Error: 저장 실패 안내 및 재시도. 별도 페이지 없음.

### 2.7 Motion Specification

| Interaction | Duration | Easing |
|---|---:|---|
| 진입 → 카메라 전환 | 400ms | ease-out |
| UI 표시 및 숨김 | 200ms | ease-in-out |
| 설정 팝오버 | 180ms | ease-out |
| 제스처 가이드 | 200ms | ease-out |
| 셔터 플래시 | 100ms | ease-out |
| Toast 표시 | 200ms | ease-out |
| Toast 유지 | 2,000ms | - |
| 버튼 Hover | 120ms | ease-out |

필터 깜빡임과 셔터 플래시는 과도하지 않게 하며 `prefers-reduced-motion` 환경에서는 제거하거나 약하게 적용한다.
