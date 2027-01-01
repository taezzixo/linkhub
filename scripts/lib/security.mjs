// 보안 중심 링크 검증 규칙 (빌드·수집 스크립트 공용)
// 원칙:
// 1. 모든 링크는 https:// 만 허용한다.
// 2. API 실제 호출 엔드포인트(api.odcloud.kr, apis.data.go.kr, /v1/, 키 쿼리 등)는 차단한다.
//    링크허브는 API 자체를 표기하지 않고 "공식 신청·발급·문서 포털" 링크만 허용한다.
// 3. 공식 도메인 화이트리스트 대조로 domainVerified 배지를 산출한다.

const OFFICIAL_SUFFIXES = [
  '.go.kr',
  '.or.kr',
  '.re.kr',
  '.ac.kr',
  '.seoul.kr',
  '.gov',
  '.gov.uk',
  '.gov.sg',
  '.go.jp',
  '.europa.eu',
  '.edu',
];

const OFFICIAL_EXACT_DOMAINS = new Set([
  'data.go.kr',
  'www.data.go.kr',
  'open.neis.go.kr',
  'www.applyhome.co.kr',
  'applyhome.co.kr',
  'www.k-apt.go.kr',
  'rt.molit.go.kr',
  'www.eum.go.kr',
  'www.gov.kr',
  'hometax.go.kr',
  'www.hometax.go.kr',
  'www.wetax.go.kr',
  'www.nhis.or.kr',
  'www.nps.or.kr',
  'www.bokjiro.go.kr',
  'www.work24.go.kr',
  'www.iros.go.kr',
  'www.law.go.kr',
  'www.kipris.or.kr',
  'www.privacy.go.kr',
  'www.1365.go.kr',
  'www.realtyprice.kr',
  'www.juso.go.kr',
  'fine.fss.or.kr',
  'www.payinfo.or.kr',
  'dart.fss.or.kr',
  'opendart.fss.or.kr',
  'ecos.bok.or.kr',
  'www.weather.go.kr',
  'data.kma.go.kr',
  'www.airkorea.or.kr',
  'www.airport.kr',
  'www.price.go.kr',
  'www.foodsafetykorea.go.kr',
  'korean.visitkorea.or.kr',
  'api.visitkorea.or.kr',
  'www.safekorea.go.kr',
  'www.vworld.kr',
  'data.seoul.go.kr',
  'open.assembly.go.kr',
  'kosis.kr',
  'www.aihub.or.kr',
  'bigdata.sbiz.or.kr',
  'developers.kakao.com',
  'developers.naver.com',
  'docs.tosspayments.com',
  'developers.tosspayments.com',
  'platform.openai.com',
  'console.anthropic.com',
  'aistudio.google.com',
  'ai.google.dev',
  'cloud.google.com',
  'console.cloud.google.com',
  'developers.cloudflare.com',
  'dash.cloudflare.com',
  'docs.github.com',
  'github.com',
  'supabase.com',
  'docs.stripe.com',
  'stripe.com',
  'open-meteo.com',
  'openweathermap.org',
  'www.kaggle.com',
  'huggingface.co',
  'noonnu.cc',
  'lucide.dev',
  'unsplash.com',
  'www.pexels.com',
  'excalidraw.com',
  'squoosh.app',
  'tools.pdf24.org',
  'mermaid.live',
  'regex101.com',
  'transform.tools',
  'caniuse.com',
  'www.letskorail.com',
  'etk.srail.kr',
  'www.mvnohub.kr',
  'gocamping.or.kr',
  'www.photopea.com',
  'pairdrop.net',
  'gchq.github.io',
  'www.ncloud.com',
  'developers.portone.io',
  'developers.solapi.com',
  'developers.google.com',
  'developers.notion.com',
  'api.slack.com',
  'discord.com',
  'resend.com',
  'www.figma.com',
  'ourworldindata.org',
  'svgomg.net',
  'pagespeed.web.dev',
  // 국내 공사·공단·지역 공공포털 및 일자리·데이터 플랫폼
  'kodit.co.kr',
  'sbiz24.kr',
  'jobaba.net',
  'busanjob.net',
  'i-sh.co.kr',
  'dcco.kr',
  'umca.co.kr',
  'jpdc.co.kr',
  'gdco.co.kr',
  'cndc.kr',
  'cbdc.co.kr',
  'gndc.co.kr',
  'jndc.co.kr',
  'data.ex.co.kr',
  'data.krx.co.kr',
  'bigdata-transportation.kr',
  'bigdata-culture.kr',
  'bigdata-forest.kr',
  'bigdata-environment.kr',
  'bigdata-sme.kr',
  'data4library.kr',
  'jejudatahub.net',
  'kesis.net',
  'stat.kita.net',
  // 국내 민간 공식 개발자센터·API 신청 포털
  'nhncloud.com',
  'clovastudio.ncloud.com',
  'apicenter.commerce.naver.com',
  'developers.kakaopay.com',
  'developers.kakaomobility.com',
  'developers-apps-in-toss.toss.im',
  'developers.coupangcorp.com',
  'developers.cafe24.com',
  'developers.imweb.me',
  'smartsms.aligo.in',
  'developer.kcp.co.kr',
  'manual.inicis.com',
  'openapi.sk.com',
  'developers.nicepay.co.kr',
  'danalpay.com',
  'developers.modusign.co.kr',
  'sendbird.com',
  'developers.stibee.com',
  'docs.upbit.com',
  'console.upstage.ai',
  'developers.channel.io',
  'developers.popbill.com',
  'flitto.com',
  'hyphen.im',
  'business.daangn.com',
  'docs.bolta.io',
  'docs.steppay.kr',
  'infotech.co.kr',
  'tilko.net',
  'hectofinancial.co.kr',
  'developer.payple.kr',
  'barobill.co.kr',
  'support.jandi.com',
  'developers.vito.ai',
  'developers.flex.team',
  // 글로벌 공식 오픈데이터·개발 플랫폼
  'clerk.com',
  'hub.docker.com',
  'framer.com',
  'fonts.google.com',
  'console.groq.com',
  'fred.stlouisfed.org',
  'datasetsearch.research.google.com',
  'data.oecd.org',
  'data.un.org',
  'data.worldbank.org',
  'fao.org',
  'data.fivethirtyeight.com',
  'imf.org',
  'who.int',
  'zenodo.org',
  // 생활·업무 검증 무료 도구
  'bitwarden.com',
  'canva.com',
  'deepl.com',
  'diffchecker.com',
  'fast.com',
  'haveibeenpwned.com',
  'jsonlint.com',
  'qrcode-monkey.com',
  'speedtest.net',
  'time.is',
  'tinypng.com',
  'unitconverters.net',
  'virustotal.com',
  'wetransfer.com',
  'worldtimebuddy.com',
  'papago.naver.com',
  'translate.google.com',
  'desmos.com',
  'dillinger.io',
  'online-stopwatch.com',
  'openstreetmap.org',
  'pomofocus.io',
  'privnote.com',
  'goqr.me',
  'stackedit.io',
  'timeanddate.com',
  'wheelofnames.com',
  'saramin.co.kr',
  'map.kakao.com',
  'dic.daum.net',
  'hancomdocs.com',
  'typing.malangmalang.com',
  'xn--989a00af8jnslv3dba.com',
  'albamon.com',
  'incruit.com',
]);

// API 실제 호출 엔드포인트 및 키 유출 패턴 차단
const FORBIDDEN_API_ENDPOINT_PATTERNS = [
  /^https?:\/\/apis\.data\.go\.kr\//i,
  /^https?:\/\/api\.odcloud\.kr\//i,
  /^https?:\/\/api\.openai\.com\/v\d/i,
  /^https?:\/\/api\.anthropic\.com\/v\d/i,
  /^https?:\/\/api\.github\.com\//i,
  /[?&](serviceKey|api[_-]?key|access[_-]?token|secret|client_secret)=/i,
];

export function extractDomain(rawUrl) {
  const u = new URL(rawUrl);
  return u.hostname.toLowerCase();
}

export function isOfficialDomain(hostname) {
  const host = hostname.toLowerCase();
  if (OFFICIAL_EXACT_DOMAINS.has(host)) return true;
  if (OFFICIAL_EXACT_DOMAINS.has(host.replace(/^www\./, ''))) return true;
  return OFFICIAL_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

export function validateLinkUrl(rawUrl, options = {}) {
  const { kind = 'public-portal' } = options;
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { ok: false, reason: 'URL이 비어 있습니다.' };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: '유효한 URL 형식이 아닙니다.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: '보안 원칙상 https:// 링크만 등록할 수 있습니다.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'URL에 인증 정보(사용자명·비밀번호)를 포함할 수 없습니다.' };
  }

  for (const pattern of FORBIDDEN_API_ENDPOINT_PATTERNS) {
    if (pattern.test(parsed.href)) {
      return {
        ok: false,
        reason:
          'API 실제 호출 엔드포인트나 키 파라미터는 등록할 수 없습니다. 공식 신청·문서 페이지 URL을 사용하세요.',
      };
    }
  }

  // api-apply 항목은 /v1/ /v2/ 같은 직접 API 호출 경로를 추가 차단
  if (kind === 'api-apply' && /\/api\/v\d+\//i.test(parsed.pathname)) {
    return {
      ok: false,
      reason: 'API 직접 호출 경로 대신 공식 발급·신청 페이지 URL을 등록하세요.',
    };
  }

  const domain = parsed.hostname.toLowerCase();
  return {
    ok: true,
    domain,
    domainVerified: isOfficialDomain(domain),
  };
}

export function getRegistrableRoot(hostname) {
  const parts = hostname.toLowerCase().replace(/^www\./, '').split('.');
  if (parts.length <= 2) return parts.join('.');
  const lastTwo = parts.slice(-2).join('.');
  if (['co.kr', 'go.kr', 'or.kr', 're.kr', 'ac.kr', 'ne.kr'].includes(lastTwo)) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

export function isSuspiciousRedirect(originalUrl, finalUrl) {
  try {
    const origRoot = getRegistrableRoot(extractDomain(originalUrl));
    const finalRoot = getRegistrableRoot(extractDomain(finalUrl));
    return origRoot !== finalRoot;
  } catch {
    return true;
  }
}
