import type { ApprovalType, CommercialUse, LinkKind, PricingTier, ZoneId } from '../types';

export interface ZoneMeta {
  id: ZoneId;
  label: string;
  shortLabel: string;
  path: string;
  headline: string;
  description: string;
  searchPlaceholder: string;
  categories: string[];
}

export const ZONES: Record<ZoneId, ZoneMeta> = {
  life: {
    id: 'life',
    label: '생활·공공',
    shortLabel: '생활·공공',
    path: '/life',
    headline: '사칭·광고 없이 바로 여는 공식 생활·공공 링크',
    description:
      '정부 민원, 부동산 실거래가, 금융·복지 조회부터 가입 없는 무료 웹 도구까지 공식 출처만 검증해 모았습니다.',
    searchPlaceholder: '예: 등기부등본, 실거래가, 연말정산, PDF 합치기, 출국장...',
    categories: [
      '행정·민원',
      '부동산·주거',
      '금융·세금·복지',
      '교통·날씨·생활',
      '일상 무료 도구',
    ],
  },
  builder: {
    id: 'builder',
    label: '빌더·개발',
    shortLabel: '빌더·개발',
    path: '/builder',
    headline: '보안 걱정 없이 공식 발급 페이지로 바로 가는 API·빌더 허브',
    description:
      'API 엔드포인트·키를 직접 노출하지 않고 공식 신청·발급 페이지로 안전하게 연결합니다. 데이터셋·AI·디자인 도구와 활용 조합까지 한 번에 확인하세요.',
    searchPlaceholder: '예: 기상청 API, 청약홈, 카카오 지도, 무료 폰트, AI 스튜디오...',
    categories: [
      '공공 API 신청',
      '국내 민간 API 신청',
      '해외 공개 API 신청',
      '데이터셋·통계',
      'AI·개발·디자인 도구',
    ],
  },
};

export const KIND_LABEL: Record<LinkKind, string> = {
  'public-portal': '공공·공식 포털',
  'life-tool': '생활 무료 도구',
  'api-apply': 'API 공식 신청',
  dataset: '데이터셋·통계',
  'builder-tool': '빌더·개발 도구',
};

export const PRICING_LABEL: Record<PricingTier, string> = {
  free: '완전 무료',
  freemium: '무료 플랜 있음',
  paid: '유료',
};

export const COMMERCIAL_LABEL: Record<CommercialUse, string> = {
  allowed: '상업 이용 가능',
  attribution: '출처 표기 필요',
  'non-commercial': '비상업 전용',
  'check-terms': '공식 약관 확인',
};

export const APPROVAL_LABEL: Record<ApprovalType, string> = {
  none: '신청 불필요',
  instant: '즉시 발급',
  review: '심사 후 발급',
  'account-only': '가입 후 이용',
};

export const SITE_META = {
  name: '링크허브',
  nameEn: 'LinkHub',
  domain: 'linkhub.midas-box.com',
  url: 'https://linkhub.midas-box.com',
  repoUrl: 'https://github.com/taezzixo/linkhub',
};
