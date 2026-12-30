# 링크허브 (LinkHub)

> 일상·공공 필수 링크(**생활·공공**)와 공식 API 신청·빌더 리소스(**빌더·개발**)를 구역별로 모아 두고, 검증된 공식 사이트로 안전하게 바로 연결하는 통합 링크 도감

- **운영 도메인:** `https://linkhub.midas-box.com` (메인 도메인 `midas-box.com`)
- **Workers 이름:** `linkhub`
- **인프라 비용:** 월 0원 (GitHub Actions + Cloudflare Workers 정적 자산)

## 핵심 특징

- **2대 구역 탭 분리:** 일반인용 `생활·공공(/life)`과 개발자·기획자용 `빌더·개발(/builder)` 분리 운영 + 개인 `내 작업대(/saved)`
- **보안 중심 API 다이렉트 링크:** API 엔드포인트·파라미터·인증키를 직접 노출하거나 중계하지 않고, 공식 도메인 검증을 거친 **공식 API 신청·발급 페이지**로 다이렉트 이동
- **공식 출처 검증 & 링크 헬스체크:** `*.go.kr`, `*.or.kr`, 주요 공식 개발자 포털 화이트리스트 검증 및 주간 HTTP 생존·리다이렉트 도메인 변조 점검
- **활용 조합 레시피:** 목적별 공식 링크·API 신청 묶음 제공
- **로그인 없는 내 작업대:** `localStorage` 폴더 저장 및 압축 URL 한 줄 공유

## 로컬 실행

```bash
npm ci
npm run build:data
npm test
npm run dev
```

## 배포 (Cloudflare Workers)

```bash
npm run build
npx wrangler deploy
```

자세한 구조는 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)를 참고하세요.
