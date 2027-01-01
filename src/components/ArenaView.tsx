import { useCallback, useEffect, useState } from 'react';
import { SITE_META } from '../config/taxonomy';
import { isSafeOutboundUrl } from '../lib/security';
import type { ArenaComment, ArenaItem, ArenaPeriod } from '../types';
import { ExternalIcon, SearchIcon, ShieldCheckIcon } from './Icons';

const ARENA_CATEGORIES = [
  '대시보드·데이터',
  '웹 도구·유틸',
  'AI·웹 서비스',
  '티스토리·블로그',
  '재미·콘텐츠',
] as const;

const REPORT_REASONS = [
  '도박·불법 사이트',
  '성인·유해 콘텐츠',
  '사칭·피싱 의심',
  '스팸·홍보 도배',
  '접속 불가·깨진 링크',
] as const;

const PERIOD_TABS: Array<{ id: ArenaPeriod; label: string }> = [
  { id: 'week', label: '이번 주 TOP' },
  { id: 'month', label: '이번 달' },
  { id: 'all', label: '명예의 전당' },
  { id: 'new', label: '최신 등록' },
];

function suggestCategory(rawUrl: string): string | null {
  try {
    const host = new URL(rawUrl.trim()).hostname.toLowerCase();
    if (
      host.endsWith('.tistory.com') ||
      host.endsWith('.velog.io') ||
      host === 'velog.io' ||
      host.endsWith('.brunch.co.kr') ||
      host.endsWith('.blogspot.com') ||
      host.endsWith('.notion.site') ||
      host === 'blog.naver.com'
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

interface ArenaViewProps {
  highlightId: string | null;
  onTotalChange?: (total: number) => void;
}

export function ArenaView({ highlightId, onTotalChange }: ArenaViewProps) {
  const [period, setPeriod] = useState<ArenaPeriod>('week');
  const [category, setCategory] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<ArenaItem[]>([]);
  const [totalApproved, setTotalApproved] = useState(0);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [myVotes, setMyVotes] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // 모달 상태
  const [showSubmit, setShowSubmit] = useState(false);
  const [reportTarget, setReportTarget] = useState<ArenaItem | null>(null);
  const [badgeTarget, setBadgeTarget] = useState<ArenaItem | null>(null);

  // 댓글 펼침 상태
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(highlightId);
  const [commentsByItem, setCommentsByItem] = useState<Record<string, ArenaComment[]>>({});
  const [commentAuthor, setCommentAuthor] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);

  // 등록 폼 상태
  const [formUrl, setFormUrl] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<string>(ARENA_CATEGORIES[0]);
  const [formCategoryManual, setFormCategoryManual] = useState(false);
  const [formSummary, setFormSummary] = useState('');
  const [formMaker, setFormMaker] = useState('');
  const [formNote, setFormNote] = useState('');
  const [formWebsite, setFormWebsite] = useState(''); // honeypot
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // 신고 폼 상태
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportDetail, setReportDetail] = useState('');
  const [reporting, setReporting] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const fetchArena = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ period, category });
      if (query.trim()) params.set('q', query.trim());
      const res = await fetch(`/api/arena/items?${params.toString()}`);
      if (!res.ok) throw new Error('아레나 데이터를 불러오지 못했습니다.');
      const data = (await res.json()) as {
        totalApproved: number;
        categoryCounts: Record<string, number>;
        myVotes: string[];
        items: ArenaItem[];
      };
      setItems(data.items ?? []);
      setTotalApproved(data.totalApproved ?? 0);
      setCategoryCounts(data.categoryCounts ?? {});
      setMyVotes(new Set(data.myVotes ?? []));
      onTotalChange?.(data.totalApproved ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : '오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  }, [period, category, query, onTotalChange]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchArena();
    }, query ? 220 : 0);
    return () => clearTimeout(timer);
  }, [fetchArena, query]);

  const loadComments = useCallback(async (id: string) => {
    const res = await fetch(`/api/arena/items/${encodeURIComponent(id)}/comments`);
    if (res.ok) {
      const data = (await res.json()) as { comments: ArenaComment[] };
      setCommentsByItem((prev) => ({ ...prev, [id]: data.comments ?? [] }));
    }
  }, []);

  useEffect(() => {
    if (openCommentsId) {
      void loadComments(openCommentsId);
    }
  }, [openCommentsId, loadComments]);

  const handleToggleVote = async (id: string) => {
    const res = await fetch(`/api/arena/items/${encodeURIComponent(id)}/vote`, {
      method: 'POST',
    });
    if (!res.ok) {
      showToast('추천 처리 중 오류가 발생했습니다.');
      return;
    }
    const data = (await res.json()) as { voted: boolean; upvoteCount: number };
    setMyVotes((prev) => {
      const next = new Set(prev);
      if (data.voted) next.add(id);
      else next.delete(id);
      return next;
    });
    setItems((prev) =>
      prev.map((it) =>
        it.id === id
          ? {
              ...it,
              upvoteCount: data.upvoteCount,
              periodVotes: Math.max(0, it.periodVotes + (data.voted ? 1 : -1)),
            }
          : it
      )
    );
  };

  const handleSubmitSite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/arena/items', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          url: formUrl,
          title: formTitle,
          category: formCategory,
          summary: formSummary,
          makerName: formMaker,
          makerNote: formNote,
          website: formWebsite,
        }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setSubmitError(data.error || '등록에 실패했습니다.');
        return;
      }
      setShowSubmit(false);
      setFormUrl('');
      setFormTitle('');
      setFormSummary('');
      setFormMaker('');
      setFormNote('');
      setFormCategoryManual(false);
      showToast(data.message || '아레나에 등록되었습니다!');
      setPeriod('new');
      setCategory('all');
      void fetchArena();
    } catch {
      setSubmitError('네트워크 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePostComment = async (itemId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    setCommentSubmitting(true);
    try {
      const res = await fetch(`/api/arena/items/${encodeURIComponent(itemId)}/comments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ authorName: commentAuthor, body: commentBody }),
      });
      const data = (await res.json()) as { error?: string; comment?: ArenaComment };
      if (!res.ok) {
        showToast(data.error || '의견 등록에 실패했습니다.');
        return;
      }
      setCommentBody('');
      if (data.comment) {
        setCommentsByItem((prev) => ({
          ...prev,
          [itemId]: [data.comment!, ...(prev[itemId] ?? [])],
        }));
        setItems((prev) =>
          prev.map((it) => (it.id === itemId ? { ...it, commentCount: it.commentCount + 1 } : it))
        );
      }
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    setReporting(true);
    try {
      const res = await fetch(`/api/arena/items/${encodeURIComponent(reportTarget.id)}/report`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason: reportReason, detail: reportDetail }),
      });
      const data = (await res.json()) as { error?: string; message?: string; quarantined?: boolean };
      if (!res.ok) {
        showToast(data.error || '신고 접수에 실패했습니다.');
        return;
      }
      setReportTarget(null);
      setReportDetail('');
      showToast(data.message || '신고가 접수되었습니다.');
      if (data.quarantined) {
        void fetchArena();
      }
    } finally {
      setReporting(false);
    }
  };

  const makeBadgeHtml = (item: ArenaItem) =>
    `<a href="${SITE_META.url}/arena?highlight=${encodeURIComponent(item.id)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:999px;background:#0f172a;color:#fff;font-family:sans-serif;font-size:13px;font-weight:700;text-decoration:none;">🏆 링크허브 사이트 랭킹 아레나 참여 중 · 응원하기</a>`;

  return (
    <>
      <section className="zone-hero">
        <div className="container">
          <div className="hero-top">
            <div className="hero-copy">
              <div className="hero-eyebrow arena">
                <ShieldCheckIcon />
                <span>누구나 올리고 투표하는 오픈 랭킹 보드 · 자동 보안 필터 적용</span>
              </div>
              <h1 className="hero-title">사이트 랭킹 아레나</h1>
              <p className="hero-desc">
                직접 만든 대시보드, 티스토리 블로그, 무료 웹 도구, AI 서비스를 등록해 대중의
                추천과 피드백을 받아보세요. 자동 1차 보안·불법 키워드 필터를 통과하면 즉시
                등재됩니다.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-end' }}>
              <button
                type="button"
                className="primary-link-btn arena"
                style={{ flex: '0 0 auto', height: 44, padding: '0 20px', fontSize: '0.92rem' }}
                onClick={() => setShowSubmit(true)}
              >
                + 내 사이트 올리기
              </button>
              <span style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
                신고 3건 누적 시 자동 격리 · 불법 사이트 도메인 영구 밴
              </span>
            </div>
          </div>

          <div className="search-bar-wrap">
            <div className="search-row">
              <div className="arena-period-tabs" role="tablist" aria-label="랭킹 기간">
                {PERIOD_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={period === t.id}
                    className={`arena-period-btn ${period === t.id ? 'active' : ''}`}
                    onClick={() => setPeriod(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="search-input-box" style={{ flex: '1 1 240px' }}>
                <SearchIcon className="search-icon" />
                <input
                  type="search"
                  className="search-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="사이트 이름, 도메인, 제작자 검색..."
                  aria-label="아레나 검색"
                />
              </div>
            </div>

            <div className="category-pills" role="group" aria-label="아레나 구분판">
              <button
                type="button"
                className={`pill ${category === 'all' ? 'active arena' : ''}`}
                onClick={() => setCategory('all')}
              >
                전체 ({totalApproved})
              </button>
              {ARENA_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`pill ${category === cat ? 'active arena' : ''}`}
                  onClick={() => setCategory(cat)}
                >
                  {cat} ({categoryCounts[cat] ?? 0})
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="container main-content">
        {toast && (
          <div className="banner-box" style={{ marginBottom: 18 }}>
            <span>{toast}</span>
          </div>
        )}

        {loading && <div className="empty-state">아레나 랭킹을 불러오는 중입니다...</div>}
        {!loading && error && (
          <div className="empty-state">
            <h3>불러오지 못했습니다</h3>
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="empty-state">
            <h3>아직 이 구분판에 등록된 사이트가 없습니다</h3>
            <p>첫 번째 출품작을 올려 이번 주 1위에 도전해 보세요!</p>
            <button
              type="button"
              className="primary-link-btn arena"
              style={{ flex: '0 0 auto', marginTop: 14 }}
              onClick={() => setShowSubmit(true)}
            >
              + 내 사이트 올리기
            </button>
          </div>
        )}

        {!loading && !error && items.length > 0 && category === 'all' && !query.trim() && !highlightId ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {/* 전체 종합 랭킹 게시판 */}
            <section className="board-box" aria-label="아레나 종합 랭킹 게시판">
              <header className="board-header">
                <div className="board-header-left">
                  <h2 className="board-title">
                    🏆 전체 종합 랭킹 ({PERIOD_TABS.find((t) => t.id === period)?.label})
                  </h2>
                  <span className="board-count arena">{items.length}</span>
                </div>
                <span className="section-meta">
                  구분판을 누르거나 아래 게시판의 전체보기로 상세 의견·배지를 확인하세요
                </span>
              </header>
              <ol className="board-list">
                {items.slice(0, 6).map((item, idx) => {
                  const rank = idx + 1;
                  const voted = myVotes.has(item.id);
                  const score =
                    period === 'week' || period === 'month' ? item.periodVotes : item.upvoteCount;
                  return (
                    <li key={item.id} className="board-row">
                      <span className={`board-rank ${rank <= 3 ? 'top arena' : ''}`}>{rank}</span>
                      <div className="board-row-main">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {isSafeOutboundUrl(item.url) ? (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer nofollow ugc"
                              className="board-row-title"
                            >
                              {item.title}
                            </a>
                          ) : (
                            <span className="board-row-title">{item.title}</span>
                          )}
                          <button
                            type="button"
                            className="badge badge-kind-arena"
                            style={{ border: 0 }}
                            onClick={() => {
                              setCategory(item.category);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                          >
                            {item.category}
                          </button>
                        </div>
                        <div className="board-row-meta">
                          <span className="board-domain">{item.domain}</span>
                          <span>by {item.makerName}</span>
                          <span>·</span>
                          <span>의견 {item.commentCount}</span>
                        </div>
                      </div>
                      <div className="board-row-actions">
                        <button
                          type="button"
                          className={`board-upvote-chip ${voted ? 'voted' : ''}`}
                          aria-pressed={voted}
                          onClick={() => void handleToggleVote(item.id)}
                        >
                          <span>▲</span>
                          <span>{score}</span>
                        </button>
                        <button
                          type="button"
                          className="ghost-btn"
                          style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                          onClick={() => {
                            setCategory(item.category);
                            setOpenCommentsId(item.id);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          상세
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            {/* 구분판별 랭킹 게시판 (2열 그리드) */}
            <div>
              <div className="section-header">
                <h2 className="section-title">구분판별 랭킹 게시판</h2>
                <span className="section-meta">각 게시판의 전체보기를 누르면 해당 구분판 탭으로 이동합니다</span>
              </div>
              <div className="board-grid">
                {ARENA_CATEGORIES.map((cat) => {
                  const catItems = items.filter((it) => it.category === cat);
                  const topItems = catItems.slice(0, 5);
                  return (
                    <section key={cat} className="board-box" aria-label={`${cat} 랭킹 게시판`}>
                      <header className="board-header">
                        <div className="board-header-left">
                          <h3 className="board-title">{cat}</h3>
                          <span className="board-count arena">{catItems.length}</span>
                        </div>
                        <button
                          type="button"
                          className="board-more-btn arena"
                          onClick={() => {
                            setCategory(cat);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          전체보기 →
                        </button>
                      </header>

                      {topItems.length === 0 ? (
                        <div className="board-empty">
                          <div>아직 등록된 사이트가 없습니다.</div>
                          <button
                            type="button"
                            className="ghost-btn"
                            style={{ marginTop: 8 }}
                            onClick={() => {
                              setFormCategory(cat);
                              setFormCategoryManual(true);
                              setShowSubmit(true);
                            }}
                          >
                            + {cat} 첫 사이트 올리기
                          </button>
                        </div>
                      ) : (
                        <ol className="board-list">
                          {topItems.map((item, idx) => {
                            const rank = idx + 1;
                            const voted = myVotes.has(item.id);
                            const score =
                              period === 'week' || period === 'month'
                                ? item.periodVotes
                                : item.upvoteCount;
                            return (
                              <li key={item.id} className="board-row">
                                <span className={`board-rank ${rank <= 3 ? 'top arena' : ''}`}>
                                  {rank}
                                </span>
                                <div className="board-row-main">
                                  {isSafeOutboundUrl(item.url) ? (
                                    <a
                                      href={item.url}
                                      target="_blank"
                                      rel="noopener noreferrer nofollow ugc"
                                      className="board-row-title"
                                      title={item.summary}
                                    >
                                      {item.title}
                                    </a>
                                  ) : (
                                    <span className="board-row-title">{item.title}</span>
                                  )}
                                  <div className="board-row-meta">
                                    <span className="board-domain">{item.domain}</span>
                                    <span>by {item.makerName}</span>
                                    <span>·</span>
                                    <span>의견 {item.commentCount}</span>
                                  </div>
                                </div>
                                <div className="board-row-actions">
                                  <button
                                    type="button"
                                    className={`board-upvote-chip ${voted ? 'voted' : ''}`}
                                    aria-pressed={voted}
                                    onClick={() => void handleToggleVote(item.id)}
                                  >
                                    <span>▲</span>
                                    <span>{score}</span>
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                      )}

                      {catItems.length > 5 && (
                        <footer className="board-footer">
                          <button
                            type="button"
                            className="board-footer-btn"
                            onClick={() => {
                              setCategory(cat);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                          >
                            {cat} 전체 {catItems.length}건 보기 →
                          </button>
                        </footer>
                      )}
                    </section>
                  );
                })}
              </div>
            </div>
          </div>
        ) : !loading && !error && items.length > 0 && (
          <>
            {category !== 'all' && (
              <div className="section-header" style={{ marginBottom: 14 }}>
                <h2 className="section-title">{category} 전체 랭킹</h2>
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() => setCategory('all')}
                >
                  ← 전체 게시판으로
                </button>
              </div>
            )}
            <div className="arena-list">
              {items.map((item, idx) => {
                const rank = idx + 1;
                const voted = myVotes.has(item.id);
                const highlighted = highlightId === item.id;
                const commentsOpen = openCommentsId === item.id;
                const itemComments = commentsByItem[item.id] ?? [];

                return (
                  <article
                    key={item.id}
                    className={`arena-card ${highlighted ? 'highlighted' : ''}`}
                    data-arena-id={item.id}
                  >
                    <div className="arena-card-main">
                      <div
                        className={`arena-rank ${
                          rank === 1 ? 'top1' : rank === 2 ? 'top2' : rank === 3 ? 'top3' : ''
                        }`}
                      >
                        {rank}
                      </div>

                      <div className="arena-body">
                        <div className="card-badges-top" style={{ marginBottom: 6 }}>
                          <span className="badge badge-kind-arena">{item.category}</span>
                          {item.isOwner && <span className="badge badge-verified">운영자 출품</span>}
                          <span className="domain-mono">{item.domain}</span>
                          <span style={{ fontSize: '0.76rem', color: 'var(--ink-soft)' }}>
                            by {item.makerName}
                          </span>
                        </div>

                        <h2 className="arena-title">
                          {isSafeOutboundUrl(item.url) ? (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer nofollow ugc"
                            >
                              {item.title}
                            </a>
                          ) : (
                            item.title
                          )}
                        </h2>
                        <p className="arena-summary">{item.summary}</p>
                        {item.makerNote && (
                          <div className="arena-maker-note">💬 제작자 한마디: {item.makerNote}</div>
                        )}

                        <div className="arena-actions-row">
                          {isSafeOutboundUrl(item.url) && (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer nofollow ugc"
                              className="secondary-btn"
                              style={{ height: 32, fontSize: '0.78rem' }}
                            >
                              <span>방문하기</span>
                              <ExternalIcon />
                            </a>
                          )}
                          <button
                            type="button"
                            className="ghost-btn"
                            onClick={() =>
                              setOpenCommentsId((cur) => (cur === item.id ? null : item.id))
                            }
                          >
                            의견 {item.commentCount}
                          </button>
                          <button
                            type="button"
                            className="ghost-btn"
                            onClick={() => setBadgeTarget(item)}
                          >
                            랭킹 배지
                          </button>
                          <button
                            type="button"
                            className="ghost-btn"
                            onClick={() => setReportTarget(item)}
                          >
                            신고
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        className={`upvote-btn ${voted ? 'voted' : ''}`}
                        aria-pressed={voted}
                        onClick={() => void handleToggleVote(item.id)}
                      >
                        <span className="upvote-arrow">▲</span>
                        <span className="upvote-num">
                          {period === 'week' || period === 'month'
                            ? item.periodVotes
                            : item.upvoteCount}
                        </span>
                        <span className="upvote-label">
                          {period === 'week'
                            ? '주간'
                            : period === 'month'
                              ? '월간'
                              : '추천'}
                        </span>
                      </button>
                    </div>

                    {commentsOpen && (
                      <div className="arena-comments-panel">
                        <form
                          className="comment-form"
                          onSubmit={(e) => void handlePostComment(item.id, e)}
                        >
                          <input
                            type="text"
                            className="form-input"
                            style={{ maxWidth: 150 }}
                            placeholder="닉네임 (선택)"
                            maxLength={24}
                            value={commentAuthor}
                            onChange={(e) => setCommentAuthor(e.target.value)}
                          />
                          <input
                            type="text"
                            className="form-input"
                            style={{ flex: 1 }}
                            placeholder="사용 후기, 응원, 개선 아이디어를 한 줄로 남겨주세요 (200자 이내)"
                            maxLength={200}
                            value={commentBody}
                            onChange={(e) => setCommentBody(e.target.value)}
                            required
                          />
                          <button
                            type="submit"
                            className="primary-link-btn arena"
                            style={{ flex: '0 0 auto', height: 38 }}
                            disabled={commentSubmitting}
                          >
                            {commentSubmitting ? '등록 중' : '남기기'}
                          </button>
                        </form>

                        {itemComments.length === 0 ? (
                          <div style={{ fontSize: '0.82rem', color: 'var(--ink-soft)', marginTop: 10 }}>
                            아직 의견이 없습니다. 첫 번째 응원이나 피드백을 남겨보세요!
                          </div>
                        ) : (
                          <div className="comment-list">
                            {itemComments.map((c) => (
                              <div key={c.id} className="comment-item">
                                <div className="comment-meta">
                                  <strong>{c.authorName}</strong>
                                  <span>{new Date(c.createdAt).toLocaleDateString('ko-KR')}</span>
                                </div>
                                <div>{c.body}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* 사이트 등록 모달 */}
      {showSubmit && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowSubmit(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h2>사이트 랭킹 아레나에 내 사이트 올리기</h2>
            <p style={{ margin: '0 0 14px', fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
              자동 1차 보안 필터(`https://`, 불법·도박·성인·사칭 키워드, 차단 도메인 검사)를
              통과하면 즉시 등록됩니다. 위반 신고 시 관리자 검토 후 도메인이 영구 차단(밴)됩니다.
            </p>
            <form className="arena-form" onSubmit={(e) => void handleSubmitSite(e)}>
              <label className="form-label">
                <span>사이트 주소 (HTTPS 필수) *</span>
                <input
                  type="url"
                  className="form-input"
                  required
                  placeholder="https://my-site.tistory.com 또는 https://my-app.com"
                  value={formUrl}
                  onChange={(e) => {
                    const next = e.target.value;
                    setFormUrl(next);
                    if (!formCategoryManual) {
                      const suggested = suggestCategory(next);
                      if (suggested) setFormCategory(suggested);
                    }
                  }}
                />
              </label>

              <label className="form-label">
                <span>구분판 (직접 선택 · 도메인별 자동 추천) *</span>
                <select
                  className="form-input"
                  value={formCategory}
                  onChange={(e) => {
                    setFormCategory(e.target.value);
                    setFormCategoryManual(true);
                  }}
                >
                  {ARENA_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-label">
                <span>사이트 이름 (2~60자) *</span>
                <input
                  type="text"
                  className="form-input"
                  required
                  minLength={2}
                  maxLength={60}
                  placeholder="예: 내 동네 카페 지도 / 로이의 개발 티스토리"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                />
              </label>

              <label className="form-label">
                <span>한 줄 소개 (8~160자) *</span>
                <input
                  type="text"
                  className="form-input"
                  required
                  minLength={8}
                  maxLength={160}
                  placeholder="어떤 문제를 해결하거나 어떤 정보를 볼 수 있는지 짧게 적어주세요"
                  value={formSummary}
                  onChange={(e) => setFormSummary(e.target.value)}
                />
              </label>

              <label className="form-label">
                <span>제작자 이름 / 닉네임 (선택)</span>
                <input
                  type="text"
                  className="form-input"
                  maxLength={30}
                  placeholder="예: 홍길동 또는 팀 이름"
                  value={formMaker}
                  onChange={(e) => setFormMaker(e.target.value)}
                />
              </label>

              <label className="form-label">
                <span>제작자 한마디 · 듣고 싶은 피드백 (선택)</span>
                <input
                  type="text"
                  className="form-input"
                  maxLength={240}
                  placeholder="예: 모바일 UX가 편한지 의견 부탁드립니다!"
                  value={formNote}
                  onChange={(e) => setFormNote(e.target.value)}
                />
              </label>

              {/* 스팸 봇 차단용 숨김 허니팟 */}
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={formWebsite}
                onChange={(e) => setFormWebsite(e.target.value)}
                style={{ position: 'absolute', left: '-9999px', opacity: 0 }}
                aria-hidden="true"
              />

              {submitError && (
                <div className="badge badge-dead" style={{ padding: '8px 10px', fontSize: '0.82rem' }}>
                  {submitError}
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <button
                  type="submit"
                  className="primary-link-btn arena"
                  disabled={submitting}
                >
                  {submitting ? '보안 검사 및 등록 중...' : '보안 검사 후 바로 등록하기'}
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setShowSubmit(false)}
                >
                  취소
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 신고 모달 */}
      {reportTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setReportTarget(null)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h2>불법·유해 사이트 신고</h2>
            <p style={{ margin: '0 0 12px', fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
              대상: <strong>{reportTarget.title}</strong> ({reportTarget.domain})<br />
              신고가 3건 누적되면 즉시 자동 격리되며, 관리자가 확인 후 도메인을 영구 밴합니다.
            </p>
            <form className="arena-form" onSubmit={(e) => void handleReportSubmit(e)}>
              <label className="form-label">
                <span>신고 사유 *</span>
                <select
                  className="form-input"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                >
                  {REPORT_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-label">
                <span>상세 내용 (선택, 200자 이내)</span>
                <input
                  type="text"
                  className="form-input"
                  maxLength={200}
                  placeholder="위반 정황을 간단히 적어주세요"
                  value={reportDetail}
                  onChange={(e) => setReportDetail(e.target.value)}
                />
              </label>
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <button
                  type="submit"
                  className="primary-link-btn"
                  style={{ background: 'var(--dead)' }}
                  disabled={reporting}
                >
                  {reporting ? '접수 중...' : '신고 접수하기'}
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setReportTarget(null)}
                >
                  취소
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 랭킹 배지 HTML 복사 모달 */}
      {badgeTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setBadgeTarget(null)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h2>내 사이트용 아레나 랭킹 배지</h2>
            <p style={{ margin: '0 0 14px', fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
              아래 HTML을 티스토리·블로그·웹사이트 하단에 붙이면 방문자가 바로 와서 추천할 수
              있습니다.
            </p>
            <div
              style={{
                padding: 16,
                background: 'var(--surface-subtle)',
                borderRadius: 10,
                marginBottom: 12,
                textAlign: 'center',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 14px',
                  borderRadius: 999,
                  background: '#0f172a',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                🏆 링크허브 사이트 랭킹 아레나 참여 중 · 응원하기
              </span>
            </div>
            <textarea
              readOnly
              rows={4}
              className="form-input"
              style={{ height: 'auto', padding: 10, fontFamily: 'monospace', fontSize: '0.78rem' }}
              value={makeBadgeHtml(badgeTarget)}
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button
                type="button"
                className="primary-link-btn arena"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(makeBadgeHtml(badgeTarget));
                    showToast('랭킹 배지 HTML이 복사되었습니다!');
                    setBadgeTarget(null);
                  } catch {
                    showToast('복사 권한이 없습니다. 위 코드를 직접 선택해 복사해 주세요.');
                  }
                }}
              >
                HTML 코드 복사하기
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setBadgeTarget(null)}
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
