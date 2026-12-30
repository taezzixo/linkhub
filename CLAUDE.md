# CLAUDE.md — 링크허브 (`linkhub`) 작업 가이드

이 저장소는 **링크허브 (LinkHub)** 서비스의 정본 저장소입니다.
- **서비스 주소:** `https://linkhub.midas-box.com` (Cloudflare Workers: `linkhub`, 메인 도메인: `midas-box.com`)
- **기획서 정본:** Notion `아이디어노트` → `[대시보드 제조기] 링크허브` → `[링크허브] 기획서 v0.1`
- **아키텍처 기준:** `docs/ARCHITECTURE.md` (기본 구성도 v1 계승 — 서버리스 정적 배포, 월 0원)

## 절대 지켜야 할 핵심 원칙

1. **보안상 API 자체 비표기 원칙 (가장 중요)**
   - API 엔드포인트 URL(`api.*.kr/v1/...`), 요청/응답 스펙 원문, 파라미터, 인증키·시크릿을 코드나 JSON에 넣지 않는다.
   - API 항목(`kind: "api-apply"`)은 오직 **공식 발급·신청 페이지(`targetUrl`) 및 공식 문서 메인(`docsUrl`)으로 다이렉트 이동**만 제공한다.
   - 모든 외부 링크는 `https://`와 공식 도메인 화이트리스트 검증(`scripts/lib/security.mjs`, `src/lib/security.ts`)을 통과해야 하며, 새 탭 이동 시 `rel="noopener noreferrer"`를 강제한다.
2. **2대 구역 분리 유지**
   - `life` (**생활·공공**, `/life`)와 `builder` (**빌더·개발**, `/builder`)를 상단 탭과 경로로 명확히 구분한다.
   - 개인 북마크(`내 작업대`, `/saved`)는 브라우저 `localStorage`에만 저장하며 서버로 전송하지 않는다.
3. **고정 ID 불변 원칙**
   - `lf-`(생활·공공), `bd-`(빌더·민간 API 신청), `dg-`(공공데이터포털 신청), `gh-`(해외 공개 API 포털), `rc-`(레시피), `manual-`(수동 등록) ID는 한 번 부여하면 절대 바꾸지 않는다.
4. **공개 저장소 보안**
   - 비밀 키·토큰·개인정보 커밋 금지. v0.1은 API 키 없이 동작한다.

## 자주 쓰는 명령어

```bash
npm run build:data   # data/seed-*.json → 검증·정규화 → public/data/*.json 생성
npm run check:links  # 주간 링크 생존·리다이렉트 도메인 변조 점검
npm test             # 단위 테스트 (보안 규칙, 검색/필터, 오버라이드, 0건 가드)
npm run build        # build:data → tsc --noEmit → vite build → prerender.mjs
npm run dev          # 로컬 개발 서버
```
