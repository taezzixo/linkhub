import { APPROVAL_LABEL, COMMERCIAL_LABEL, KIND_LABEL, PRICING_LABEL } from '../config/taxonomy';
import { isSafeOutboundUrl } from '../lib/security';
import type { LinkItem } from '../types';
import { BookmarkIcon, ExternalIcon, ShieldCheckIcon } from './Icons';

interface LinkCardProps {
  item: LinkItem;
  saved: boolean;
  onToggleSave: (id: string) => void;
  onOpenDetail: (id: string) => void;
}

export function LinkCard({ item, saved, onToggleSave, onOpenDetail }: LinkCardProps) {
  const safe = isSafeOutboundUrl(item.targetUrl);
  const ctaLabel =
    item.kind === 'api-apply' ? '공식 API 신청하기' : '공식 사이트 바로가기';

  return (
    <article className="link-card" data-item-id={item.id}>
      <div>
        <div className="card-top">
          <div className="card-badges-top">
            <span
              className={`badge ${
                item.zone === 'builder' ? 'badge-kind-builder' : 'badge-kind-life'
              }`}
            >
              {KIND_LABEL[item.kind]}
            </span>
            {item.domainVerified && (
              <span className="badge badge-verified" title="공식 도메인 화이트리스트 확인 완료">
                <ShieldCheckIcon />
                공식 출처
              </span>
            )}
            {item.health.status === 'warn' && (
              <span className="badge badge-warn" title={item.health.note}>
                점검 필요
              </span>
            )}
            {item.health.status === 'dead' && (
              <span className="badge badge-dead" title={item.health.note}>
                접속 불가
              </span>
            )}
          </div>

          <button
            type="button"
            className="bookmark-btn"
            aria-pressed={saved}
            aria-label={saved ? `${item.name} 작업대에서 제거` : `${item.name} 내 작업대에 저장`}
            onClick={() => onToggleSave(item.id)}
          >
            <BookmarkIcon filled={saved} />
          </button>
        </div>

        <div style={{ marginTop: 12 }}>
          <button
            type="button"
            className="card-title-btn"
            onClick={() => onOpenDetail(item.id)}
          >
            <h3 className="card-title">{item.name}</h3>
          </button>
          <div className="card-provider">
            <span>{item.provider}</span>
            <span>·</span>
            <span className="domain-mono">{item.officialDomain}</span>
          </div>
          <p className="card-summary">{item.summary}</p>
        </div>
      </div>

      <div>
        <div className="card-meta-row" style={{ marginBottom: 12 }}>
          <span className="badge badge-neutral">{PRICING_LABEL[item.pricing.tier]}</span>
          {!item.access.signupRequired ? (
            <span className="badge badge-verified">무가입</span>
          ) : (
            <span className="badge badge-neutral">{APPROVAL_LABEL[item.access.approvalType]}</span>
          )}
          {item.access.localOnly && <span className="badge badge-verified">로컬 처리</span>}
          <span className="badge badge-neutral">
            {COMMERCIAL_LABEL[item.pricing.commercialUse]}
          </span>
        </div>

        <div className="card-actions">
          {safe ? (
            <a
              href={item.targetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`primary-link-btn ${item.zone}`}
            >
              <span>{ctaLabel}</span>
              <ExternalIcon />
            </a>
          ) : (
            <span className="badge badge-dead">안전 검증 대기</span>
          )}
          <button
            type="button"
            className="secondary-btn"
            onClick={() => onOpenDetail(item.id)}
          >
            상세
          </button>
        </div>
      </div>
    </article>
  );
}
