# API 키 및 환경 변수 목록 (값 없음)

> **규칙:** 이 문서에는 변수 이름과 용도만 기록하며, 실제 비밀 값은 절대 커밋하지 않습니다.

## v0.1 현재 상태

- **비밀 키 없음:** v0.1은 시드 기반 정적 빌드 + 공개 HTTP 상태 점검으로 동작하므로 GitHub Secrets가 필요하지 않습니다.

## 공개 빌드 변수 (Cloudflare Workers 빌드 환경)

| 변수명 | 용도 | 예시 |
| --- | --- | --- |
| `SITE_URL` | `prerender.mjs`의 canonical URL 및 `sitemap.xml` 기준 주소 | `https://linkhub.midas-box.com` |
| `VITE_ADSENSE_CLIENT` (선택) | 구글 애드센스 승인 후 활성화할 클라이언트 ID | `ca-pub-xxxxxxxxxxxxxxxx` |
