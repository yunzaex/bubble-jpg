# RENDERING — 비눗방울 및 빈티지 디카 필터

## 1. 비눗방울 구현 방식 비교

| 방법 | 구현 | 난이도 (5점) | 시각적 완성도 (5점) | 평가 |
|---|---|---:|---:|---|
| A. CSS Gradient | 투명한 원형 요소에 그라데이션 적용 | 1 | 2 | 쉽지만 그래픽 스티커처럼 보이기 쉬움 |
| B. Canvas 2D + Sprite Texture | 사실적인 투명 비눗방울 이미지를 크기·회전·투명도·변형과 함께 렌더링 | 2 | 4 | 빠르게 높은 완성도 확보 가능, 실시간 환경 반사는 어려움 |
| C. WebGL2 + GLSL | 투명도, 반사, 무지갯빛, 굴절을 GPU에서 계산 | 4 | 5 | 실제 웹캠 영상과 자연스럽게 합성, 광학적 효과 근사 |
| D. Three.js | 실제 3D 구체 및 조명·재질·환경 반사 | 5 | 5 | 복잡한 3D 장면에 적합하나 현재 범위에는 과도할 수 있음 |

난이도와 완성도는 설계 단계의 상대적 평가이다. 초기 PoC는 B, 최종 목표는 C. Canvas 2D와 텍스처만으로도 레퍼런스에 충분히 가까운 결과를 얻으면 WebGL로 교체할 필요는 없다.

## 2. 비눗방울 재질 요소

| 요소 | 의미 | 중요도 |
|---|---|---|
| Transparency | 내부로 배경이 투과되는 효과 | 필수 |
| Thin-film Interference | 비누막 두께에 따른 무지갯빛 | 필수 |
| Specular Reflection | 광원이 반사되는 흰색 하이라이트 | 필수 |
| Fresnel Effect | 가장자리에서 반사가 강해짐 | 높음 |
| Refraction | 비눗방울을 통과하는 배경의 미세한 왜곡 | 높음 |
| Environment Reflection | 주변 환경이 표면에 반사됨 | 높음 |
| Depth of Field | 카메라 거리별 초점 흐림 | 보통 |
| Motion Blur | 이동하는 비눗방울의 잔상 | 보통 |

### Thin-film Interference (박막 간섭)

비누막의 앞·뒷면에서 반사된 빛의 간섭으로 특정 파장이 강조되거나 약해진다. 단순히 무지개색을 칠하는 것과 다르다. 광학 경로 차이의 단순 근사:

$$\Delta\approx 2nd\cos\theta$$

- `n`: 비누막 굴절률
- `d`: 비누막 두께
- `θ`: 비누막 내부 굴절각

MVP에서 물리적으로 완전한 파장별 계산까지 필요하지 않다. 막 두께와 보는 각도에 따른 색 변화를 셰이더로 근사한다.

### 레퍼런스에서 추출한 핵심 표현

- 비눗방울 내부는 거의 투명하게 두고 주변부에 부분적인 반사광과 무지갯빛을 둔다.
- 일정한 무지개 테두리보다 불규칙하고 강한 하이라이트를 사용한다. 위치 및 강도는 개체별로 조금씩 달리한다.
- 광택이 있는 플라스틱 공이나 형광색 스티커가 아닌 얇은 비누막처럼 보이게 한다.
- 카메라와 가까운 것처럼 보이는 큰 비눗방울에는 상대적으로 흐린 초점을 적용한다.
- 터질 때 별, 하트 대신 작은 물방울을 표현한다.
- 색감·노이즈·모션 블러를 합성된 영상 전체에 적용한다.

### 재질 조절용 PoC 파라미터

기존 SVG 개념 시뮬레이션의 조절 항목은 가장자리 반사 65%, 하이라이트 85%, 무지갯빛 강도 80%, 초점 흐림 8%, 밝은/어두운 배경 비교였다. 이는 그래픽 방향을 설명하기 위한 값이며 실제 GLSL 또는 Canvas 파라미터로 그대로 확정하는 값은 아니다. 실제 개발에서는 동일한 웹캠 장면에서 각 효과를 조절해 결과를 비교한다.

## 3. WebGL / GLSL 설계

```mermaid
flowchart TD
  A[카메라 프레임: WebGL Texture] --> B[Bubble Fragment Shader]
  B --> C[합성 결과]
  C --> D[Post-processing Shader]
  D --> E[최종 화면]
```

- 비눗방울마다 실제 3D 모델을 만들기보다는 원형 영역에서 구체처럼 보이는 표면 법선을 계산한다.
- Bubble Fragment Shader에서 Fresnel, Thin Film, Refraction, Specular Highlight, Alpha를 계산한다.
- 웹캠 텍스처 샘플링 위치를 조금 이동하여 배경의 미세한 굴절을 근사한다.
- Post-processing Shader에서 Color Grading, Grain, Blur 등을 적용한다.
- 단일 웹캠만으로 실제 주변 환경 전체를 복원하는 것은 아니며 반사·굴절은 시각적 근사로 구현한다.
- Canvas PoC가 만족스럽다면 전체 WebGL 교체를 강제하지 않는다. 렌더러를 분리해 선택할 수 있도록 한다.

### 참고 구현 및 자료 (기존 설계에서 제시)

| 자료 | 활용 |
|---|---|
| [Soap Bubble GLSL Shader](https://glint.restokin.co.uk/examples/soap-bubbles) | 박막 간섭 및 반사광 |
| [Soap Bubble — Ray Kiln](https://www.raykiln.dev/soap-bubble/) | 비눗방울 물리 기반 색상 계산 |
| [pompa-iridiscencia — GitHub](https://github.com/SantiagoGR11/pompa-iridiscencia) | WebGL 기반 박막 간섭 시뮬레이션 |
| [Physically Based Soap Bubble Synthesis for VR](https://doi.org/10.3390/app11073090) | 사실적 비눗방울 재질 연구 |

자료는 구현 방향을 이해하기 위한 참고용이며 그대로 복제하지 않는다. 외부 텍스처·코드 사용 시 라이선스를 확인한다. 이번 문서 제작에서는 기존 링크를 다시 검증하지 않았다.

## 4. 디지털카메라 감성

CCD 디카를 연상시키는 디지털 노이즈, 플래시, 저해상도, 색 번짐을 표현한다.

| 효과 | English Keyword | 구현 |
|---|---|---|
| 과노출 | Exposure / Highlight Clipping | 밝기 및 하이라이트 제한 |
| 디지털 노이즈 | Sensor Noise | 픽셀 단위 밝기·색상 노이즈 |
| 빛 번짐 | Bloom | 밝은 영역 추출 후 블러 |
| 색수차 | Chromatic Aberration | RGB 채널 좌표 미세 이동 |
| 저해상도 | Downsampling | 낮은 해상도로 렌더링 후 확대 |
| 모션 블러 | Temporal Motion Blur | 이전 프레임과 현재 프레임 혼합 |
| 압축 질감 | JPEG Artifacts | 블록 및 색상 압축 질감 근사 |
| 색감 보정 | Color Grading | RGB 및 감마 조정 |
| 주변부 어둡게 | Vignette | 가장자리 밝기 감소 |
| 날짜 표시 | Date Stamp | Canvas 텍스트 렌더링, Rokkitt 500 |

### 4.1 프리셋

| 필터 | 특징 |
|---|---|
| Night Flash | 대표 필터. 어두운 그림자, 강한 하이라이트, 밝은 피부, 선명한 반사광 및 디지털 노이즈 |
| Daydream | 부드러운 과노출, 바랜 녹색·노란색, 자연광 및 역광 느낌 |
| Faded Memory | 낮은 채도, 모션 블러, 색수차, 저해상도, 오래된 사진의 잔상 |
| Original | 원본 색감과 비눗방울만 제공. 필터 및 grain 우회 |

Night Flash는 소프트웨어로 디카 플래시 사진의 색감과 대비를 흉내 내는 것이며 실제 광원으로 조명하는 효과는 아니다. 방의 조명에 따라 결과는 달라질 수 있다.

### 4.2 필터 파라미터 초기값

| Parameter | Night Flash | Daydream | Faded Memory | Original |
|---|---:|---:|---:|---:|
| Exposure | +0.30 | +0.25 | -0.05 | 0 |
| Contrast | 1.25 | 0.90 | 0.88 | 1.00 |
| Saturation | 0.90 | 0.85 | 0.70 | 1.00 |
| Bloom | 0.25 | 0.40 | 0.15 | 0 |
| Grain | 0.35 | 0.20 | 0.45 | 0 |
| Chromatic Aberration | 0.60px | 0.30px | 1.20px | 0 |
| Vignette | 0.25 | 0.05 | 0.15 | 0 |
| Motion Trail | 0.05 | 0.05 | 0.25 | 0 |
| Resolution Scale | 0.85 | 0.90 | 0.65 | 1.00 |

```ts
interface FilterPreset {
  exposure: number;
  contrast: number;
  saturation: number;
  bloom: number;
  grain: number;
  chromaticAberration: number;
  vignette: number;
  motionTrail: number;
  resolutionScale: number;
}
```

필터마다 독립 셰이더를 만드는 대신 공통 셰이더 및 파라미터 프리셋으로 관리한다. 초기값은 실측값이 아니며 레퍼런스와 비교하여 조정한다. 사용자 grain 슬라이더와 프리셋 값의 결합 방식은 미확정이다(ARCHITECTURE 참조).

## 5. 합성 파이프라인

```mermaid
flowchart TD
  A[01 Camera Frame: 수신, 크롭, 좌우 반전] --> B[02 Bubble Rendering: 위치, 굴절, 반사광]
  B --> C[03 Scene Compositing: 영상과 비눗방울 합성]
  C --> D[04 Color Grading: 밝기, 대비, 채도]
  D --> E[05 Post-processing: 그레인, 블룸, 색수차, 모션 블러]
  E --> F[06 Date Stamp: 옵션 ON 시]
  F --> G[07 Final Output: 화면, 사진, 영상]
```

웹캠에만 필터를 입힌 후 선명한 비눗방울을 덧그리지 않는다. 합성 후 동일한 후처리를 적용하여 합성 티를 줄인다. 날짜는 후처리 다음에 합성하고 UI는 출력 Canvas 외부에 둔다.

## 6. 날짜 및 저장 렌더링

날짜는 기본 ON. Rokkitt Medium 500, `#E6A34A`, `0.02em`, 24px 기준, `YYYY/MM/DD` 형식, 우측 하단에 배치한다. 자세한 규격은 [DESIGN.md](DESIGN.md) 참조. Canvas 캡처 전 서체 로딩을 확인한다.

JPEG 사진 및 녹화에는 최종 합성 결과물만 포함한다. 로고, 컨트롤, 안내, 인식 좌표, REC 타이머는 제외한다. 저장 비율은 현재 화면 크롭을 따르며, 워터마크는 넣지 않는다.

## 7. 기술 위험 및 대응

| 문제 | 대응 |
|---|---|
| 좌우 반전 시 손 좌표 불일치 | 카메라 및 랜드마크 동일 변환 |
| 전체 화면 크롭 시 좌표 불일치 | 원본과 출력 화면 좌표 매핑 |
| 손이 입을 가릴 때 인식 실패 | 추적 손실 유예 및 부드러운 전환 |
| 비눗방울 떨림 | EMA 등 평활화 |
| 제스처 반복 오인식 | 유지 시간, 히스테리시스, 재입력 제한 |
| 비눗방울 과다 생성 | 최대 개수 및 수명 제한 |
| MediaPipe 프레임 저하 | 추론·렌더링 주기 분리, Worker 검토 |
| 화면 크기 변경 | Canvas 크기 및 좌표 매핑 재계산 |
| 카메라와 UI 중복 저장 | UI를 Canvas 외부 DOM에 배치 |
| 녹화 메모리 증가 | 녹화 시간 제한 및 자원 정리 |
| Safari 녹화 포맷 차이 | 지원 MIME 타입 런타임 확인 |
| 카메라 스트림 누수 | 트랙, 렌더링 루프 해제 |

자세한 인수 조건은 [QUALITY.md](QUALITY.md) 참조.
