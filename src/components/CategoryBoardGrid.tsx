import { PRICING_LABEL } from '../config/taxonomy';
import { isSafeOutboundUrl } from '../lib/security';
import type { LinkItem, ZoneId } from '../types';
import { BookmarkIcon, ExternalIcon, ShieldCheckIcon } from './Icons';

interface CategoryBoardGridProps {
  zone: ZoneId;
  categories: string[];
  items: LinkItem[];
  savedIds: Set<string>;
  rowsPerBoard?: number;
  onSelectCategory: (category: string) => void;
  onOpenDetail: (id: string) => void;
  onToggleSave: (id: string) => void;
}

export function CategoryBoardGrid({
  zone,
  categories,
  items,
  savedIds,
  rowsPerBoard = 6,
  onSelectCategory,
  onOpenDetail,
  onToggleSave,
}: CategoryBoardGridProps) {
  return (
    <div className="board-grid">
      {categories.map((cat) => {
        const catItems = items.filter((it) => it.category === cat);
        const topItems = catItems.slice(0, rowsPerBoard);

        return (
          <section key={cat} className="board-box" aria-label={`${cat} 게시판`}>
            <header className="board-header">
              <div className="board-header-left">
                <h3 className="board-title">{cat}</h3>
                <span className={`board-count ${zone}`}>{catItems.length}</span>
              </div>
              <button
                type="button"
                className={`board-more-btn ${zone}`}
                onClick={() => onSelectCategory(cat)}
              >
                전체보기 →
              </button>
            </header>

            {topItems.length === 0 ? (
              <div className="board-empty">등록된 링크가 없습니다.</div>
            ) : (
              <ol className="board-list">
                {topItems.map((item, idx) => {
                  const rank = idx + 1;
                  const saved = savedIds.has(item.id);
                  const safe = isSafeOutboundUrl(item.targetUrl);

                  return (
                    <li key={item.id} className="board-row">
                      <span
                        className={`board-rank ${
                          rank <= 3 ? `top ${zone}` : ''
                        }`}
                      >
                        {rank}
                      </span>

                      <div className="board-row-main">
                        <button
                          type="button"
                          className="board-row-title"
                          onClick={() => onOpenDetail(item.id)}
                          title={item.summary}
                        >
                          {item.name}
                        </button>
                        <div className="board-row-meta">
                          <span className="board-domain">{item.officialDomain}</span>
                          {item.domainVerified && (
                            <span className="board-verified-dot" title="공식 도메인 확인됨">
                              <ShieldCheckIcon />
                            </span>
                          )}
                          <span className="board-mini-tag">
                            {PRICING_LABEL[item.pricing.tier]}
                          </span>
                          {!item.access.signupRequired && (
                            <span className="board-mini-tag ok">무가입</span>
                          )}
                        </div>
                      </div>

                      <div className="board-row-actions">
                        <button
                          type="button"
                          className={`board-icon-btn ${saved ? 'saved' : ''}`}
                          aria-pressed={saved}
                          aria-label={saved ? `${item.name} 북마크 제거` : `${item.name} 북마크`}
                          onClick={() => onToggleSave(item.id)}
                        >
                          <BookmarkIcon filled={saved} />
                        </button>
                        {safe && (
                          <a
                            href={item.targetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`board-go-btn ${zone}`}
                            title={item.kind === 'api-apply' ? '공식 API 신청 바로가기' : '공식 사이트 열기'}
                          >
                            <span>{item.kind === 'api-apply' ? '신청' : '열기'}</span>
                            <ExternalIcon />
                          </a>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            {catItems.length > rowsPerBoard && (
              <footer className="board-footer">
                <button
                  type="button"
                  className="board-footer-btn"
                  onClick={() => onSelectCategory(cat)}
                >
                  {cat} 나머지 {catItems.length - rowsPerBoard}건 더 보기 →
                </button>
              </footer>
            )}
          </section>
        );
      })}
    </div>
  );
}
