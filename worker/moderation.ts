// 사이트 랭킹 아레나 자동 1차 보안·불법 키워드 필터 & 도메인 차단 유틸리티
// Node 테스트와 Cloudflare Worker 양쪽에서 그대로 실행 가능한 순수 모듈

export const ARENA_CATEGORIES = [
  '대시보드·데이터',
  '웹 도구·유틸',
  'AI·웹 서비스',
  '티스토리·블로그',
  '재미·콘텐츠',
] as const;

export type ArenaCategory = (typeof ARENA_CATEGORIES)[number];

export const REPORT_REASONS = [
  '도박·불법 사이트',
  '성인·유해 콘텐츠',
  '사칭·피싱 의심',
  '스팸·홍보 도배',
  '접속 불가·깨진 링크',
] as const;

export const AUTO_QUARANTINE_REPORTS = 3;

// 공유 호스팅 플랫폼: 밴 시 플랫폼 전체가 아닌 해당 서브도메인(hostname)만 차단
const SHARED_HOST_ROOTS = new Set([
  'tistory.com',
  'workers.dev',
  'pages.dev',
  'github.io',
  'vercel.app',
  'netlify.app',
  'notion.site',
  'blogspot.com',
  'velog.io',
  'naver.com',
  'brunch.co.kr',
  'medium.com',
  'midas-box.com',
]);

// API 직접 호출 엔드포인트 및 키 유출 패턴 (링크허브 전역 보안 원칙)
const FORBIDDEN_API_PATTERNS = [
  /^https?:\/\/apis\.data\.go\.kr\//i,
  /^https?:\/\/api\.odcloud\.kr\//i,
  /^https?:\/\/api\.openai\.com\/v\d/i,
  /^https?:\/\/api\.anthropic\.com\/v\d/i,
  /^https?:\/\/api\.github\.com\//i,
  /[?&](serviceKey|api[_-]?key|access[_-]?token|secret|client_secret)=/i,
];

// 사설/로컬 네트워크 주소 차단
const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/,
];

// 불법·도박·성인·사칭 자동 차단 키워드 (URL, 제목, 소개, 댓글 공통 검사)
const BLOCKED_KEYWORDS = [
  '토토',
  '사설토토',
  '안전놀이터',
  '메이저놀이터',
  '먹튀검증',
  '먹튀사이트',
  '카지노',
  '바카라',
  '슬롯머신',
  '홀덤펍불법',
  '온라인도박',
  '스포츠배팅',
  '불법도박',
  '야동',
  '성인사이트',
  '19금',
  '출장안마',
  '출장마사지',
  '조건만남',
  '오피사이트',
  '유흥알바',
  '불법대출',
  '작업대출',
  '소액결제현금화',
  '카드깡',
  '마약',
  '대포통장',
  '보이스피싱',
  'casino',
  'gambling',
  'bet365',
  '1xbet',
  'pornhub',
  'xvideos',
  'xnxx',
  'onlyfans-leak',
  'adult-cam',
  'slotmachine',
];

export function extractRegistrableRoot(hostname: string): string {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  const parts = host.split('.');
  if (parts.length <= 2) return host;
  const lastTwo = parts.slice(-2).join('.');
  if (['co.kr', 'go.kr', 'or.kr', 're.kr', 'ac.kr', 'ne.kr'].includes(lastTwo)) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

export function getBanTargetDomain(hostname: string): string {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  const root = extractRegistrableRoot(host);
  return SHARED_HOST_ROOTS.has(root) ? host : root;
}

export function normalizeSubmissionUrl(rawUrl: string): {
  ok: true;
  url: string;
  normalizedUrl: string;
  domain: string;
  banKey: string;
} | {
  ok: false;
  reason: string;
} {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { ok: false, reason: '사이트 주소를 입력해 주세요.' };
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length > 400) {
    return { ok: false, reason: 'URL 길이는 400자 이하여야 합니다.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'https:// 로 시작하는 올바른 웹 주소를 입력해 주세요.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: '보안 원칙상 https:// 사이트만 등록할 수 있습니다.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'URL에 계정 정보를 포함할 수 없습니다.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host.includes('.') || PRIVATE_HOST_PATTERNS.some((re) => re.test(host))) {
    return { ok: false, reason: '외부에서 접속 가능한 공개 도메인만 등록할 수 있습니다.' };
  }

  if (FORBIDDEN_API_PATTERNS.some((re) => re.test(parsed.href))) {
    return {
      ok: false,
      reason: 'API 직접 호출 엔드포인트나 키 파라미터가 포함된 주소는 등록할 수 없습니다.',
    };
  }

  // 트래킹 파라미터 제거 + 끝 슬래시 정규화
  parsed.hash = '';
  for (const key of Array.from(parsed.searchParams.keys())) {
    if (/^utm_|^fbclid$|^gclid$/i.test(key)) {
      parsed.searchParams.delete(key);
    }
  }
  const cleanHref = parsed.toString();
  const normalizedUrl = cleanHref.replace(/\/$/, '').toLowerCase();
  const banKey = getBanTargetDomain(host);

  return {
    ok: true,
    url: cleanHref,
    normalizedUrl,
    domain: host.replace(/^www\./, ''),
    banKey,
  };
}

export function findBlockedKeyword(texts: string[]): string | null {
  const combined = texts
    .join(' ')
    .toLowerCase()
    .replace(/[\s._-]+/g, '');
  const rawLower = texts.join(' ').toLowerCase();

  for (const kw of BLOCKED_KEYWORDS) {
    const compactKw = kw.toLowerCase().replace(/[\s._-]+/g, '');
    if (rawLower.includes(kw.toLowerCase()) || combined.includes(compactKw)) {
      return kw;
    }
  }
  return null;
}

export function suggestCategoryByUrl(rawUrl: string): ArenaCategory | null {
  try {
    const host = new URL(rawUrl.trim()).hostname.toLowerCase();
    if (
      host.endsWith('.tistory.com') ||
      host.endsWith('.velog.io') ||
      host === 'velog.io' ||
      host.endsWith('.brunch.co.kr') ||
      host.endsWith('.blogspot.com') ||
      host.endsWith('.notion.site') ||
      host === 'blog.naver.com' ||
      host.endsWith('.medium.com')
    ) {
      return '티스토리·블로그';
    }
    if (host.includes('dash') || host.endsWith('.midas-box.com')) {
      return '대시보드·데이터';
    }
    return null;
  } catch {
    return null;
  }
}

export interface SubmissionInput {
  title: string;
  url: string;
  category: string;
  summary: string;
  makerName: string;
  makerNote?: string;
}

export function validateSubmissionInput(input: SubmissionInput):
  | {
      ok: true;
      clean: {
        title: string;
        url: string;
        normalizedUrl: string;
        domain: string;
        banKey: string;
        category: ArenaCategory;
        summary: string;
        makerName: string;
        makerNote: string;
      };
    }
  | { ok: false; reason: string; blockedKeyword?: string } {
  const title = (input.title ?? '').trim().replace(/\s+/g, ' ');
  const summary = (input.summary ?? '').trim().replace(/\s+/g, ' ');
  const makerName = (input.makerName ?? '').trim().replace(/\s+/g, ' ') || '익명 메이커';
  const makerNote = (input.makerNote ?? '').trim().replace(/\s+/g, ' ');

  if (title.length < 2 || title.length > 60) {
    return { ok: false, reason: '사이트 이름은 2~60자 사이로 입력해 주세요.' };
  }
  if (summary.length < 8 || summary.length > 160) {
    return { ok: false, reason: '한 줄 소개는 8~160자 사이로 입력해 주세요.' };
  }
  if (makerName.length > 30) {
    return { ok: false, reason: '제작자 이름은 30자 이하로 입력해 주세요.' };
  }
  if (makerNote.length > 240) {
    return { ok: false, reason: '제작자 한마디는 240자 이하로 입력해 주세요.' };
  }

  const category = ARENA_CATEGORIES.includes(input.category as ArenaCategory)
    ? (input.category as ArenaCategory)
    : null;
  if (!category) {
    return { ok: false, reason: '올바른 구분판(카테고리)을 선택해 주세요.' };
  }

  const urlCheck = normalizeSubmissionUrl(input.url);
  if (!urlCheck.ok) {
    return { ok: false, reason: urlCheck.reason };
  }

  const blocked = findBlockedKeyword([title, summary, makerName, makerNote, urlCheck.url]);
  if (blocked) {
    return {
      ok: false,
      blockedKeyword: blocked,
      reason: '자동 보안 필터 정책(도박·성인·사칭·불법 키워드)에 위배되어 등록이 차단되었습니다.',
    };
  }

  return {
    ok: true,
    clean: {
      title,
      url: urlCheck.url,
      normalizedUrl: urlCheck.normalizedUrl,
      domain: urlCheck.domain,
      banKey: urlCheck.banKey,
      category,
      summary,
      makerName,
      makerNote,
    },
  };
}
