# 워터마크 제거 웹앱 — 설계 문서

작성일: 2026-06-18
상태: 승인 대기

## 1. 목적

본인 소유 이미지의 자체 워터마크를 제거·재배치하기 위한 내부 팀 도구. 사용자는
이미지를 드래그&드롭하고, (선택적으로) 메모로 특이사항을 남긴 뒤 버튼 하나를 눌러
워터마크가 제거된 이미지를 받는다. UI는 한 화면으로 끝날 만큼 단순해야 한다.

> 합법적 사용 전제: 권리 없는 타인의 워터마크 제거 용도로는 사용하지 않는다.

## 2. 확정된 전제 (브레인스토밍 결과)

- **편집 백엔드:** Gemini 2.5 Flash Image (nano-banana) 기본. `ImageEditor` 인터페이스
  뒤에 두어 환경변수로 fal 구현으로 교체 가능.
- **인증:** 없음 (URL을 아는 사람만 사용). 단, `APP_PASSWORD` 환경변수로 켤 수 있는
  선택적 비밀번호 게이트 자리만 남겨둔다(기본 꺼짐).
- **이력/저장:** 없음. 서버는 상태를 남기지 않는다(DB·디스크·S3 모두 없음).
- **처리 단위:** 단일/다중 모두 지원. 서버는 항상 1장씩 처리하고, 다중은 클라이언트가
  반복 호출한다.
- **배포:** Railway 단일 서비스(Nixpacks 자동 빌드).

## 3. 아키텍처

단일 Next.js(App Router) 앱. 프론트엔드와 API Route가 한 서비스에 공존한다.

```
[브라우저: 드롭존 + 메모 + 버튼]
        │  POST /api/remove  (이미지 1장 + 메모)   ← 다중이면 N번 반복 호출
        ▼
[Next.js API Route /api/remove]
        │  ImageEditor.edit(image, memo)
        ▼
[GeminiEditor]  ──(env EDITOR_BACKEND로 교체)──▶  [FalEditor]
        │
        ▼
   편집된 이미지 바이트 → 응답 → 브라우저 미리보기 + 다운로드
```

- 서버 저장 없음: 이미지는 메모리에서 처리 후 즉시 응답으로 반환.
- 외부 인프라 없음: DB·Redis·S3·워커 프로세스 전부 미사용.

## 4. 컴포넌트 (각 단위는 하나의 역할)

| 단위 | 역할 | 의존 |
|---|---|---|
| `app/page.tsx` | 단일 화면 UI: 드롭존(다중 파일), 메모, 버튼, 결과 그리드, 다운로드 | API Route |
| `app/api/remove/route.ts` | 업로드 1장 수신 → 검증 → `ImageEditor` 호출 → 이미지 반환 | ImageEditor, prompt |
| `lib/editor/types.ts` | `ImageEditor` 인터페이스: `edit(image: Buffer, memo: string) → Buffer` | 없음 |
| `lib/editor/gemini.ts` | Gemini 2.5 Flash Image 구현 | `GOOGLE_API_KEY` |
| `lib/editor/fal.ts` | (선택, 나중에 채움) fal 구현 | `FAL_KEY` |
| `lib/editor/index.ts` | `EDITOR_BACKEND` env 보고 구현 선택 (기본 gemini) | gemini, fal |
| `lib/prompt.ts` | 기본 워터마크 제거 지시문 + 사용자 메모 합성 | 없음 |
| `lib/auth.ts` | (선택) `APP_PASSWORD` 설정 시 요청 검증, 미설정 시 통과 | 없음 |

## 5. 데이터 흐름

1. 사용자가 이미지 1장 이상 드롭 → 각 항목 즉시 원본 미리보기.
2. (선택) 메모 입력 → "워터마크 제거" 버튼 클릭.
3. 클라이언트가 각 이미지를 `multipart/form-data`로 `/api/remove`에 POST.
   - 동시 호출은 2~3개로 제한, 한 장 실패해도 나머지는 계속.
4. 서버: 파일 타입·크기 검증 → 프롬프트 합성 → `ImageEditor.edit()` 호출.
5. 결과 이미지 바이트 반환 → 해당 항목이 결과 미리보기 + "다운로드" + "재시도"로 전환.
6. 여러 장일 때 "전체 다운로드" 제공.

## 6. UI 동작

- 결과 1장이면 단일 before/after 뷰, 여러 장이면 그리드.
- 각 항목 상태: `대기 → 처리중 → 완료 / 실패`. 항목별 다운로드·재시도.
- 한 번에 처리할 최대 장수 소프트 제한(기본 10, env `MAX_BATCH`로 조절).

## 7. 에러 처리

- 잘못된 파일형식·과대 용량 → 클라이언트에서 즉시 거부 메시지(서버 호출 안 함).
- 모델 호출 실패·타임아웃 → 해당 항목만 실패 표시 + 재시도 버튼. 서버는 무상태이므로
  재시도는 단순 재요청.
- API 키 누락 → 서버 시작 시 명확한 에러 로그.

## 8. 명시적 스코프 제외 (ChatGPT 계획서 대비 제거)

SAM/OpenCV 마스킹 파이프라인, 모드 선택, 별도 QA 단계, 보조 LLM(프롬프트 보정),
Redis 큐/워커, PostgreSQL, S3/R2 스토리지, 개인 계정/로그인. 배치 ZIP 묶음 다운로드는
선택 사항으로 후순위.

## 9. 테스트 전략

- `ImageEditor`를 mock 구현으로 주입하여 `/api/remove`의 검증·에러·응답 경로를 실제 API
  비용 없이 테스트.
- `lib/prompt.ts` 프롬프트 합성 단위 테스트(메모 유무, 빈 메모 처리).
- `lib/editor/index.ts` 백엔드 선택 로직 단위 테스트(env 분기).

## 10. 배포 (Railway)

- 단일 서비스. `npm run build` → `npm start`.
- 환경변수: `GOOGLE_API_KEY`(필수), `EDITOR_BACKEND`(기본 gemini), `FAL_KEY`(선택),
  `MAX_BATCH`(선택), `APP_PASSWORD`(선택).
- 서버 저장이 없어 영구 볼륨 불필요.

## 11. 기술 스택

- Next.js (App Router, TypeScript)
- 편집 API: Google Generative AI SDK (Gemini 2.5 Flash Image), 후순위로 fal
- 테스트: 프로젝트 기본 러너(Vitest 또는 next 권장 설정)
