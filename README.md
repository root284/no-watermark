# 워터마크 제거 (Watermark Remover)

이미지를 드래그&드롭하고 버튼 한 번으로 워터마크를 제거하는 내부 팀 도구.
메모를 적으면 편집 모델이 참고합니다. 단일/다중 이미지 모두 지원합니다.

> 본인 소유 이미지의 워터마크 제거용입니다. 권리 없는 타인의 워터마크 제거에는 사용하지 마세요.

## 동작 방식

브라우저(드롭존 + 메모 + 버튼) → `/api/remove` (이미지 1장씩) → `ImageEditor`
(기본 Gemini 2.5 Flash Image) → 편집된 이미지 반환. 서버는 아무것도 저장하지 않습니다.

다중 이미지는 클라이언트가 동시 3개씩 `/api/remove`를 반복 호출합니다.

## 로컬 실행

```bash
npm install
cp .env.example .env.local   # GOOGLE_API_KEY 채우기
npm run dev                  # http://localhost:3000
```

Google AI Studio에서 발급한 키를 `GOOGLE_API_KEY`에 넣으세요.

## 테스트

```bash
npm test
```

## 환경변수

| 변수 | 필수 | 설명 |
|---|---|---|
| `GOOGLE_API_KEY` | ✅ | Gemini 2.5 Flash Image 키 |
| `EDITOR_BACKEND` | | `gemini`(기본) 또는 `fal`(스텁) |
| `GEMINI_MODEL` | | 모델 id 오버라이드 |
| `FAL_KEY` | | fal 백엔드용 (선택) |
| `APP_PASSWORD` | | 설정 시 공유 비밀번호 게이트 활성화 |
| `NEXT_PUBLIC_MAX_BATCH` | | 한 번에 처리할 최대 장수 (기본 10) |

## Railway 배포

1. 이 저장소를 GitHub에 올리고 Railway에서 New Project → Deploy from repo.
2. Variables에 `GOOGLE_API_KEY`(필수)와 필요한 선택 변수 추가.
3. Railway가 Nixpacks로 `npm install` → `npm run build` → `npm start` 자동 실행.
   서버 저장이 없어 영구 볼륨은 필요 없습니다.

백엔드를 fal로 바꾸려면 `lib/editor/fal.ts`를 구현하고 `EDITOR_BACKEND=fal`,
`FAL_KEY`를 설정하세요. 나머지 코드는 그대로입니다.
