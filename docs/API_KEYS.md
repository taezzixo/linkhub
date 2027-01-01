# API 키 및 환경 변수 목록 (값 없음)

> **규칙:** 이 문서에는 변수 이름과 용도만 기록하며, 실제 비밀 값은 절대 커밋하지 않습니다.

## Cloudflare Workers 비밀값 (Worker Secrets)

| 변수명 | 용도 | 저장 위치 |
| --- | --- | --- |
| `ADMIN_TOKEN` | `/admin.html`의 사이트 랭킹 아레나 신고 검토·영구 밴·도메인 차단 API 인증 토큰 | Cloudflare Workers `linkhub` Secrets |
| `VOTE_SALT` | 1인 1표 추천·신고 중복 방지를 위한 IP 단방향 SHA-256 해시 솔트 (원문 IP 미저장) | Cloudflare Workers `linkhub` Secrets |

## Cloudflare D1 바인딩

| 바인딩명 | DB 이름 | 용도 |
| --- | --- | --- |
| `DB` | `linkhub-db` | 사이트 랭킹 아레나 출품작, 추천, 댓글, 신고, 영구 차단 도메인 저장 (APAC 리전) |

## 공개 빌드 변수 (Cloudflare Workers 빌드 환경)

| 변수명 | 용도 | 예시 |
| --- | --- | --- |
| `SITE_URL` | `prerender.mjs`의 canonical URL 및 `sitemap.xml` 기준 주소 | `https://linkhub.midas-box.com` |
| `VITE_ADSENSE_CLIENT` (선택) | 구글 애드센스 승인 후 활성화할 클라이언트 ID | `ca-pub-xxxxxxxxxxxxxxxx` |
