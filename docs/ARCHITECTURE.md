# 링크허브 (LinkHub) 시스템 아키텍처

> `[기본 구성도 v1]`을 계승한 **월 0원 서버리스 정적 배포** 구조입니다.
> 서버·DB 없이 `data/` 시드와 GitHub Actions 배치가 `public/data/*.json`을 생성해 커밋하면, Cloudflare Workers(`linkhub`)가 정적 자산을 글로벌 CDN으로 서빙합니다.

## 1. 전체 구성

- **저장소 = 데이터베이스:** `data/seed-life.json`, `data/seed-builder.json`, `data/recipes.json` → `scripts/build-data.mjs` 검증·정규화 → `public/data/curated-life.json`, `public/data/curated-builder.json`, `public/data/recipes.json`, `public/data/run-log.json`
- **수동 보정:** `public/data/overrides.json` (`hide`, `patch`, `manual`) — 브라우저와 `prerender.mjs`가 공통 적용
- **주간 링크 보안·생존 점검:** `scripts/check-links.mjs`가 공식 URL에 HEAD/GET 점검 후 404/DNS 실패나 타 도메인 리다이렉트(변조 의심)를 감지해 `public/data/health.json`에 기록
- **웹 호스팅 & 도메인:** Cloudflare Workers 정적 자산(`wrangler.jsonc`, `name: "linkhub"`), 커스텀 도메인 `https://linkhub.midas-box.com`
- **SEO 프리렌더:** `scripts/prerender.mjs`가 빌드 직후 구역 허브(`/life`, `/builder`), 상세(`/r/<id>`), 레시피(`/recipe/<id>`) 정적 HTML과 `sitemap.xml`을 자동 생성
- **관리자 화면:** `/admin.html` (읽기 전용) — 수집 현황, 공식 도메인 검증율, 링크 상태, 품질 점검 확인

## 2. 보안 설계 (API 다이렉트 링크 원칙)

1. `scripts/lib/security.mjs`와 `src/lib/security.ts`가 모든 항목 URL을 검증합니다.
   - `https://` 강제 (`javascript:`, `data:`, 평문 `http:` 거부)
   - API 엔드포인트 패턴(예: `/v1/`, `api.odcloud.kr`, `apis.data.go.kr`, 쿼리 내 `serviceKey=` / `api_key=` 등) 차단 → 공식 포털/신청 페이지 URL만 통과
   - 공식 도메인 화이트리스트(`*.go.kr`, `*.or.kr`, `*.gov`, 주요 공식 개발자 포털 등) 대조로 `domainVerified` 자동 산출
2. 모든 외부 이동 링크는 `target="_blank" rel="noopener noreferrer"`를 강제합니다.
3. 사용자 북마크(`내 작업대`)는 `localStorage`에만 저장하며 서버 전송·계정 수집을 하지 않습니다.

## 3. 고정 ID 규칙

| 접두어 | 대상 | 구역 |
| --- | --- | --- |
| `lf-` | 생활·공공 공식 포털 및 무료 일상 웹 도구 | `life` |
| `bd-` | 빌더·개발 도구, 데이터셋, 국내 민간 API 공식 신청 링크 | `builder` |
| `dg-` | 공공데이터포털 OpenAPI 공식 신청 페이지 링크 | `builder` |
| `gh-` | 해외 공개 API 공식 포털·문서 링크 | `builder` |
| `rc-` | 활용 조합 레시피 (Bundle) | `life` / `builder` |
| `manual-` | 관리자 수동 추가 (`overrides.json`) | 공용 |
