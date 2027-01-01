export type ZoneId = 'life' | 'builder';

export type LinkKind =
  | 'public-portal'
  | 'life-tool'
  | 'api-apply'
  | 'dataset'
  | 'builder-tool';

export type PricingTier = 'free' | 'freemium' | 'paid';

export type CommercialUse = 'allowed' | 'attribution' | 'non-commercial' | 'check-terms';

export type ApprovalType = 'none' | 'instant' | 'review' | 'account-only';

export type HealthStatus = 'ok' | 'warn' | 'dead' | 'unchecked';

export interface PricingInfo {
  tier: PricingTier;
  freeNote: string;
  commercialUse: CommercialUse;
}

export interface AccessInfo {
  signupRequired: boolean;
  approvalType: ApprovalType;
  localOnly?: boolean;
}

export interface HealthInfo {
  status: HealthStatus;
  httpCode?: number;
  redirectedDomain?: string;
  checkedAt?: string;
  note?: string;
}

export interface LinkItem {
  id: string;
  zone: ZoneId;
  crossZone?: boolean;
  kind: LinkKind;
  name: string;
  nameEn?: string;
  summary: string;
  provider: string;
  category: string;
  tags: string[];
  targetUrl: string;
  docsUrl?: string;
  pricingUrl?: string;
  officialDomain: string;
  domainVerified: boolean;
  region: 'KR' | 'GLOBAL';
  pricing: PricingInfo;
  access: AccessInfo;
  health: HealthInfo;
  featured?: boolean;
  verifiedAt: string;
  manual?: boolean;
}

export interface RecipeStep {
  itemId: string;
  role: string;
}

export interface Recipe {
  id: string;
  zone: ZoneId;
  title: string;
  subtitle: string;
  audience: string;
  steps: RecipeStep[];
  tags: string[];
  updatedAt: string;
}

export interface OverridesFile {
  hide: string[];
  patch: Record<string, Partial<LinkItem>>;
  manual: LinkItem[];
}

export interface CatalogFile {
  generatedAt: string;
  zone: ZoneId;
  count: number;
  items: LinkItem[];
}

export interface RecipesFile {
  generatedAt: string;
  count: number;
  recipes: Recipe[];
}

export interface ExtendedCatalogFile {
  generatedAt: string;
  source: string;
  license: string;
  count: number;
  skippedSecurity: number;
  items: LinkItem[];
}

export interface RunLogEntry {
  runAt: string;
  type: 'build-data' | 'check-links';
  durationMs: number;
  lifeCount: number;
  builderCount: number;
  extendedApiCount?: number;
  recipeCount: number;
  verifiedDomainRatio: number;
  healthSummary?: {
    ok: number;
    warn: number;
    dead: number;
    unchecked: number;
  };
  warnings: string[];
}

export interface RunLogFile {
  last: RunLogEntry | null;
  history: RunLogEntry[];
}

export type ArenaPeriod = 'week' | 'month' | 'all' | 'new';

export interface ArenaItem {
  id: string;
  title: string;
  url: string;
  domain: string;
  rootDomain: string;
  category: string;
  summary: string;
  makerName: string;
  makerNote: string;
  isOwner: boolean;
  status: 'approved' | 'flagged' | 'banned';
  banReason: string;
  reportCount: number;
  upvoteCount: number;
  periodVotes: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ArenaComment {
  id: string;
  submissionId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface ArenaAdminItem extends ArenaItem {
  reports: Array<{ reason: string; detail: string; createdAt: string }>;
}

