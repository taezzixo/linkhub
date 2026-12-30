// 브라우저 측 링크 안전 검사 유틸리티 (스크립트 규칙과 동일 원칙 유지)

const FORBIDDEN_PATTERNS = [
  /^https?:\/\/apis\.data\.go\.kr\//i,
  /^https?:\/\/api\.odcloud\.kr\//i,
  /^https?:\/\/api\.openai\.com\/v\d/i,
  /^https?:\/\/api\.anthropic\.com\/v\d/i,
  /^https?:\/\/api\.github\.com\//i,
  /[?&](serviceKey|api[_-]?key|access[_-]?token|secret|client_secret)=/i,
];

export function isSafeOutboundUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return !FORBIDDEN_PATTERNS.some((re) => re.test(parsed.href));
  } catch {
    return false;
  }
}

export function formatDisplayDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}
