import {
  ARENA_CATEGORIES,
  AUTO_QUARANTINE_REPORTS,
  REPORT_REASONS,
  findBlockedKeyword,
  getBanTargetDomain,
  validateSubmissionInput,
  type ArenaCategory,
} from './moderation';

interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}

interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

interface FetcherLike {
  fetch(request: Request | string): Promise<Response>;
}

interface WorkerEnv {
  DB: D1DatabaseLike;
  ASSETS: FetcherLike;
  ADMIN_TOKEN?: string;
  VOTE_SALT?: string;
}

interface SubmissionRow {
  id: string;
  title: string;
  url: string;
  normalized_url: string;
  domain: string;
  root_domain: string;
  category: string;
  summary: string;
  maker_name: string;
  maker_note: string;
  is_owner: number;
  status: 'approved' | 'flagged' | 'banned';
  ban_reason: string;
  report_count: number;
  upvote_count: number;
  comment_count: number;
  period_votes?: number;
  created_at: string;
  updated_at: string;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function timingSafeEquals(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [da, db] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const ba = new Uint8Array(da);
  const bb = new Uint8Array(db);
  let diff = 0;
  for (let i = 0; i < ba.length; i++) {
    diff |= ba[i] ^ bb[i];
  }
  return diff === 0;
}

async function getActorHash(request: Request, env: WorkerEnv): Promise<string> {
  const ip =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';
  const salt = env.VOTE_SALT || 'linkhub-default-salt';
  return sha256Hex(`${ip}:${salt}`);
}

async function isAuthorizedAdmin(request: Request, env: WorkerEnv): Promise<boolean> {
  const expected = env.ADMIN_TOKEN;
  if (!expected) return false;
  const auth = request.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return false;
  const provided = auth.slice(7).trim();
  if (!provided) return false;
  return timingSafeEquals(provided, expected);
}

async function readJsonBody<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

function serializeSubmission(row: SubmissionRow) {
  return {
    id: row.id,
    title: row.title,
    url: row.url,
    domain: row.domain,
    rootDomain: row.root_domain,
    category: row.category,
    summary: row.summary,
    makerName: row.maker_name,
    makerNote: row.maker_note,
    isOwner: row.is_owner === 1,
    status: row.status,
    banReason: row.ban_reason,
    reportCount: row.report_count,
    upvoteCount: row.upvote_count,
    periodVotes: row.period_votes ?? row.upvote_count,
    commentCount: row.comment_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function handleListArena(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  const period = url.searchParams.get('period') || 'week';
  const category = url.searchParams.get('category') || 'all';
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();

  let sinceIso: string | null = null;
  const now = Date.now();
  if (period === 'week') {
    sinceIso = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  } else if (period === 'month') {
    sinceIso = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
  }

  let rows: SubmissionRow[] = [];
  if (sinceIso) {
    const res = await env.DB.prepare(
      `SELECT s.*, COALESCE(v.recent_votes, 0) AS period_votes
       FROM arena_submissions s
       LEFT JOIN (
         SELECT submission_id, COUNT(*) AS recent_votes
         FROM arena_votes
         WHERE created_at >= ?
         GROUP BY submission_id
       ) v ON v.submission_id = s.id
       WHERE s.status = 'approved'
       ORDER BY period_votes DESC, s.upvote_count DESC, s.created_at DESC
       LIMIT 200`
    )
      .bind(sinceIso)
      .all<SubmissionRow>();
    rows = res.results ?? [];
  } else if (period === 'new') {
    const res = await env.DB.prepare(
      `SELECT s.*, s.upvote_count AS period_votes
       FROM arena_submissions s
       WHERE s.status = 'approved'
       ORDER BY s.created_at DESC
       LIMIT 200`
    ).all<SubmissionRow>();
    rows = res.results ?? [];
  } else {
    const res = await env.DB.prepare(
      `SELECT s.*, s.upvote_count AS period_votes
       FROM arena_submissions s
       WHERE s.status = 'approved'
       ORDER BY s.upvote_count DESC, s.created_at DESC
       LIMIT 200`
    ).all<SubmissionRow>();
    rows = res.results ?? [];
  }

  const categoryCounts: Record<string, number> = {};
  for (const r of rows) {
    categoryCounts[r.category] = (categoryCounts[r.category] ?? 0) + 1;
  }

  let filtered = rows;
  if (category !== 'all') {
    filtered = filtered.filter((r) => r.category === category);
  }
  if (q) {
    const tokens = q.split(/\s+/).filter(Boolean);
    filtered = filtered.filter((r) => {
      const hay = `${r.title} ${r.summary} ${r.domain} ${r.maker_name} ${r.category}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
  }

  const voterHash = await getActorHash(request, env);
  const myVoteRows = await env.DB.prepare(
    `SELECT submission_id FROM arena_votes WHERE voter_hash = ?`
  )
    .bind(voterHash)
    .all<{ submission_id: string }>();
  const myVotes = (myVoteRows.results ?? []).map((r) => r.submission_id);

  return json({
    period,
    totalApproved: rows.length,
    categoryCounts,
    myVotes,
    items: filtered.map(serializeSubmission),
  });
}

async function handleCreateSubmission(request: Request, env: WorkerEnv): Promise<Response> {
  const body = await readJsonBody<{
    title?: string;
    url?: string;
    category?: string;
    summary?: string;
    makerName?: string;
    makerNote?: string;
    website?: string; // honeypot
  }>(request);

  if (!body) return json({ error: '잘못된 요청 형식입니다.' }, 400);
  if (body.website && body.website.trim() !== '') {
    return json({ error: '비정상적인 자동 제출이 차단되었습니다.' }, 400);
  }

  const checked = validateSubmissionInput({
    title: body.title ?? '',
    url: body.url ?? '',
    category: body.category ?? '',
    summary: body.summary ?? '',
    makerName: body.makerName ?? '',
    makerNote: body.makerNote ?? '',
  });

  if (!checked.ok) {
    console.log(
      JSON.stringify({
        event: 'arena_submit_blocked',
        reason: checked.reason,
        keyword: checked.blockedKeyword ?? null,
      })
    );
    return json({ error: checked.reason }, 400);
  }

  const { clean } = checked;

  // 차단 도메인 테이블 대조 (관리자가 밴한 도메인 영구 차단)
  const banned = await env.DB.prepare(
    `SELECT root_domain, reason FROM arena_banned_domains WHERE root_domain = ? OR root_domain = ?`
  )
    .bind(clean.banKey, clean.domain)
    .first<{ root_domain: string; reason: string }>();

  if (banned) {
    console.log(
      JSON.stringify({
        event: 'arena_submit_banned_domain',
        domain: clean.domain,
        banKey: banned.root_domain,
      })
    );
    return json(
      { error: '운영 정책 위반으로 차단된 도메인입니다. 등록할 수 없습니다.' },
      403
    );
  }

  // 중복 URL 확인
  const existing = await env.DB.prepare(
    `SELECT id, status FROM arena_submissions WHERE normalized_url = ?`
  )
    .bind(clean.normalizedUrl)
    .first<{ id: string; status: string }>();

  if (existing) {
    if (existing.status === 'banned') {
      return json({ error: '운영 정책 위반으로 영구 차단된 사이트입니다.' }, 403);
    }
    return json({ error: '이미 사이트 랭킹 아레나에 등록된 주소입니다.', existingId: existing.id }, 409);
  }

  const now = new Date().toISOString();
  const id = `ar-${crypto.randomUUID().slice(0, 10)}`;

  await env.DB.prepare(
    `INSERT INTO arena_submissions
      (id, title, url, normalized_url, domain, root_domain, category, summary, maker_name, maker_note, is_owner, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'approved', ?, ?)`
  )
    .bind(
      id,
      clean.title,
      clean.url,
      clean.normalizedUrl,
      clean.domain,
      clean.banKey,
      clean.category,
      clean.summary,
      clean.makerName,
      clean.makerNote,
      now,
      now
    )
    .run();

  const created = await env.DB.prepare(`SELECT * FROM arena_submissions WHERE id = ?`)
    .bind(id)
    .first<SubmissionRow>();

  console.log(JSON.stringify({ event: 'arena_submit_approved', id, domain: clean.domain }));

  return json(
    {
      ok: true,
      message: '자동 보안 필터를 통과해 사이트 랭킹 아레나에 즉시 등록되었습니다.',
      item: created ? serializeSubmission(created) : null,
    },
    201
  );
}

async function handleToggleVote(
  id: string,
  request: Request,
  env: WorkerEnv
): Promise<Response> {
  const item = await env.DB.prepare(
    `SELECT id, status FROM arena_submissions WHERE id = ?`
  )
    .bind(id)
    .first<{ id: string; status: string }>();

  if (!item || item.status !== 'approved') {
    return json({ error: '추천할 수 없는 항목입니다.' }, 404);
  }

  const voterHash = await getActorHash(request, env);
  const existing = await env.DB.prepare(
    `SELECT submission_id FROM arena_votes WHERE submission_id = ? AND voter_hash = ?`
  )
    .bind(id, voterHash)
    .first();

  let voted = false;
  if (existing) {
    await env.DB.prepare(
      `DELETE FROM arena_votes WHERE submission_id = ? AND voter_hash = ?`
    )
      .bind(id, voterHash)
      .run();
    voted = false;
  } else {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO arena_votes (submission_id, voter_hash, created_at) VALUES (?, ?, ?)`
    )
      .bind(id, voterHash, new Date().toISOString())
      .run();
    voted = true;
  }

  const countRow = await env.DB.prepare(
    `SELECT COUNT(*) AS cnt FROM arena_votes WHERE submission_id = ?`
  )
    .bind(id)
    .first<{ cnt: number }>();
  const upvoteCount = Number(countRow?.cnt ?? 0);

  await env.DB.prepare(
    `UPDATE arena_submissions SET upvote_count = ?, updated_at = ? WHERE id = ?`
  )
    .bind(upvoteCount, new Date().toISOString(), id)
    .run();

  return json({ ok: true, id, voted, upvoteCount });
}

async function handleListComments(id: string, env: WorkerEnv): Promise<Response> {
  const res = await env.DB.prepare(
    `SELECT id, submission_id, author_name, body, created_at
     FROM arena_comments
     WHERE submission_id = ? AND status = 'approved'
     ORDER BY created_at DESC
     LIMIT 50`
  )
    .bind(id)
    .all<{
      id: string;
      submission_id: string;
      author_name: string;
      body: string;
      created_at: string;
    }>();

  return json({
    comments: (res.results ?? []).map((c) => ({
      id: c.id,
      submissionId: c.submission_id,
      authorName: c.author_name,
      body: c.body,
      createdAt: c.created_at,
    })),
  });
}

async function handleCreateComment(
  id: string,
  request: Request,
  env: WorkerEnv
): Promise<Response> {
  const item = await env.DB.prepare(
    `SELECT id, status FROM arena_submissions WHERE id = ?`
  )
    .bind(id)
    .first<{ id: string; status: string }>();

  if (!item || item.status !== 'approved') {
    return json({ error: '의견을 남길 수 없는 항목입니다.' }, 404);
  }

  const body = await readJsonBody<{ authorName?: string; body?: string }>(request);
  if (!body) return json({ error: '잘못된 요청 형식입니다.' }, 400);

  const authorName = (body.authorName ?? '').trim().replace(/\s+/g, ' ') || '익명 방문자';
  const text = (body.body ?? '').trim().replace(/\s+/g, ' ');

  if (authorName.length > 24) {
    return json({ error: '닉네임은 24자 이하로 입력해 주세요.' }, 400);
  }
  if (text.length < 2 || text.length > 200) {
    return json({ error: '한 줄 의견은 2~200자 사이로 입력해 주세요.' }, 400);
  }

  const blocked = findBlockedKeyword([authorName, text]);
  if (blocked) {
    return json({ error: '부적절하거나 금지된 키워드가 포함되어 등록이 차단되었습니다.' }, 400);
  }

  const commentId = `cm-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO arena_comments (id, submission_id, author_name, body, status, created_at)
     VALUES (?, ?, ?, ?, 'approved', ?)`
  )
    .bind(commentId, id, authorName, text, now)
    .run();

  const countRow = await env.DB.prepare(
    `SELECT COUNT(*) AS cnt FROM arena_comments WHERE submission_id = ? AND status = 'approved'`
  )
    .bind(id)
    .first<{ cnt: number }>();

  await env.DB.prepare(
    `UPDATE arena_submissions SET comment_count = ?, updated_at = ? WHERE id = ?`
  )
    .bind(Number(countRow?.cnt ?? 0), now, id)
    .run();

  return json(
    {
      ok: true,
      comment: {
        id: commentId,
        submissionId: id,
        authorName,
        body: text,
        createdAt: now,
      },
    },
    201
  );
}

async function handleReportSubmission(
  id: string,
  request: Request,
  env: WorkerEnv
): Promise<Response> {
  const item = await env.DB.prepare(
    `SELECT id, status, report_count FROM arena_submissions WHERE id = ?`
  )
    .bind(id)
    .first<{ id: string; status: string; report_count: number }>();

  if (!item || item.status === 'banned') {
    return json({ error: '이미 처리되었거나 존재하지 않는 항목입니다.' }, 404);
  }

  const body = await readJsonBody<{ reason?: string; detail?: string }>(request);
  const reason = (body?.reason ?? '').trim();
  const detail = (body?.detail ?? '').trim().slice(0, 200);

  if (!REPORT_REASONS.includes(reason as (typeof REPORT_REASONS)[number])) {
    return json({ error: '올바른 신고 사유를 선택해 주세요.' }, 400);
  }

  const reporterHash = await getActorHash(request, env);
  const now = new Date().toISOString();

  await env.DB.prepare(
    `INSERT OR IGNORE INTO arena_reports (submission_id, reporter_hash, reason, detail, created_at)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(id, reporterHash, reason, detail, now)
    .run();

  const countRow = await env.DB.prepare(
    `SELECT COUNT(*) AS cnt FROM arena_reports WHERE submission_id = ?`
  )
    .bind(id)
    .first<{ cnt: number }>();
  const reportCount = Number(countRow?.cnt ?? 0);

  const shouldQuarantine = reportCount >= AUTO_QUARANTINE_REPORTS && item.status === 'approved';
  const nextStatus = shouldQuarantine ? 'flagged' : item.status;

  await env.DB.prepare(
    `UPDATE arena_submissions SET report_count = ?, status = ?, updated_at = ? WHERE id = ?`
  )
    .bind(reportCount, nextStatus, now, id)
    .run();

  console.log(
    JSON.stringify({
      event: 'arena_report',
      id,
      reason,
      reportCount,
      quarantined: shouldQuarantine,
    })
  );

  return json({
    ok: true,
    reportCount,
    quarantined: shouldQuarantine,
    message: shouldQuarantine
      ? '신고가 누적되어 자동 격리(숨김) 처리되었으며 관리자 검토 대기열로 이동했습니다.'
      : '신고가 접수되었습니다. 운영자가 검토 후 조치합니다.',
  });
}

async function handleAdminOverview(request: Request, env: WorkerEnv): Promise<Response> {
  if (!(await isAuthorizedAdmin(request, env))) {
    return json({ error: '관리자 인증 토큰이 올바르지 않습니다.' }, 401);
  }

  const url = new URL(request.url);
  const statusFilter = url.searchParams.get('status') || 'all';

  const allSubsRes = await env.DB.prepare(
    `SELECT * FROM arena_submissions
     ORDER BY
       CASE status WHEN 'flagged' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
       report_count DESC,
       created_at DESC
     LIMIT 300`
  ).all<SubmissionRow>();

  const allSubs = allSubsRes.results ?? [];
  const counts = {
    approved: allSubs.filter((s) => s.status === 'approved').length,
    flagged: allSubs.filter((s) => s.status === 'flagged').length,
    banned: allSubs.filter((s) => s.status === 'banned').length,
  };

  const reportsRes = await env.DB.prepare(
    `SELECT submission_id, reason, detail, created_at FROM arena_reports ORDER BY created_at DESC LIMIT 200`
  ).all<{ submission_id: string; reason: string; detail: string; created_at: string }>();

  const reportMap = new Map<string, Array<{ reason: string; detail: string; createdAt: string }>>();
  for (const r of reportsRes.results ?? []) {
    const arr = reportMap.get(r.submission_id) ?? [];
    arr.push({ reason: r.reason, detail: r.detail, createdAt: r.created_at });
    reportMap.set(r.submission_id, arr);
  }

  const bannedDomainsRes = await env.DB.prepare(
    `SELECT root_domain, reason, banned_at FROM arena_banned_domains ORDER BY banned_at DESC LIMIT 200`
  ).all<{ root_domain: string; reason: string; banned_at: string }>();

  const filteredSubs =
    statusFilter === 'all' ? allSubs : allSubs.filter((s) => s.status === statusFilter);

  return json({
    counts,
    items: filteredSubs.map((s) => ({
      ...serializeSubmission(s),
      reports: reportMap.get(s.id) ?? [],
    })),
    bannedDomains: (bannedDomainsRes.results ?? []).map((d) => ({
      domain: d.root_domain,
      reason: d.reason,
      bannedAt: d.banned_at,
    })),
  });
}

async function handleAdminItemAction(
  id: string,
  request: Request,
  env: WorkerEnv
): Promise<Response> {
  if (!(await isAuthorizedAdmin(request, env))) {
    return json({ error: '관리자 인증 토큰이 올바르지 않습니다.' }, 401);
  }

  const body = await readJsonBody<{
    action?: 'ban' | 'approve' | 'delete' | 'recategorize';
    reason?: string;
    banDomain?: boolean;
    category?: string;
  }>(request);

  if (!body?.action) return json({ error: '수행할 작업을 지정해 주세요.' }, 400);

  const item = await env.DB.prepare(`SELECT * FROM arena_submissions WHERE id = ?`)
    .bind(id)
    .first<SubmissionRow>();

  if (!item) return json({ error: '항목을 찾을 수 없습니다.' }, 404);
  const now = new Date().toISOString();

  if (body.action === 'ban') {
    const reason = (body.reason ?? '').trim() || '불법·유해·신고 누적 영구 차단';
    await env.DB.prepare(
      `UPDATE arena_submissions SET status = 'banned', ban_reason = ?, updated_at = ? WHERE id = ?`
    )
      .bind(reason, now, id)
      .run();

    if (body.banDomain !== false) {
      const banKey = getBanTargetDomain(item.domain);
      await env.DB.prepare(
        `INSERT OR REPLACE INTO arena_banned_domains (root_domain, reason, banned_at) VALUES (?, ?, ?)`
      )
        .bind(banKey, reason, now)
        .run();

      await env.DB.prepare(
        `UPDATE arena_submissions SET status = 'banned', ban_reason = ?, updated_at = ? WHERE root_domain = ?`
      )
        .bind(reason, now, banKey)
        .run();
    }

    console.log(JSON.stringify({ event: 'admin_ban', id, domain: item.domain, reason }));
    return json({ ok: true, status: 'banned' });
  }

  if (body.action === 'approve') {
    await env.DB.prepare(
      `UPDATE arena_submissions SET status = 'approved', ban_reason = '', report_count = 0, updated_at = ? WHERE id = ?`
    )
      .bind(now, id)
      .run();
    await env.DB.prepare(`DELETE FROM arena_reports WHERE submission_id = ?`).bind(id).run();
    return json({ ok: true, status: 'approved' });
  }

  if (body.action === 'recategorize') {
    if (!ARENA_CATEGORIES.includes(body.category as ArenaCategory)) {
      return json({ error: '유효하지 않은 카테고리입니다.' }, 400);
    }
    await env.DB.prepare(
      `UPDATE arena_submissions SET category = ?, updated_at = ? WHERE id = ?`
    )
      .bind(body.category, now, id)
      .run();
    return json({ ok: true, category: body.category });
  }

  if (body.action === 'delete') {
    await env.DB.prepare(`DELETE FROM arena_votes WHERE submission_id = ?`).bind(id).run();
    await env.DB.prepare(`DELETE FROM arena_comments WHERE submission_id = ?`).bind(id).run();
    await env.DB.prepare(`DELETE FROM arena_reports WHERE submission_id = ?`).bind(id).run();
    await env.DB.prepare(`DELETE FROM arena_submissions WHERE id = ?`).bind(id).run();
    return json({ ok: true, deleted: true });
  }

  return json({ error: '알 수 없는 작업입니다.' }, 400);
}

async function handleAdminAddBannedDomain(request: Request, env: WorkerEnv): Promise<Response> {
  if (!(await isAuthorizedAdmin(request, env))) {
    return json({ error: '관리자 인증 토큰이 올바르지 않습니다.' }, 401);
  }
  const body = await readJsonBody<{ domain?: string; reason?: string }>(request);
  const raw = (body?.domain ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
  if (!raw || !raw.includes('.')) {
    return json({ error: '올바른 도메인(예: bad-site.xyz)을 입력해 주세요.' }, 400);
  }
  const banKey = getBanTargetDomain(raw);
  const reason = (body?.reason ?? '').trim() || '관리자 수동 차단';
  const now = new Date().toISOString();

  await env.DB.prepare(
    `INSERT OR REPLACE INTO arena_banned_domains (root_domain, reason, banned_at) VALUES (?, ?, ?)`
  )
    .bind(banKey, reason, now)
    .run();

  await env.DB.prepare(
    `UPDATE arena_submissions SET status = 'banned', ban_reason = ?, updated_at = ? WHERE root_domain = ? OR domain = ?`
  )
    .bind(reason, now, banKey, raw)
    .run();

  return json({ ok: true, domain: banKey }, 201);
}

async function handleAdminRemoveBannedDomain(
  domain: string,
  request: Request,
  env: WorkerEnv
): Promise<Response> {
  if (!(await isAuthorizedAdmin(request, env))) {
    return json({ error: '관리자 인증 토큰이 올바르지 않습니다.' }, 401);
  }
  const clean = decodeURIComponent(domain).trim().toLowerCase();
  await env.DB.prepare(`DELETE FROM arena_banned_domains WHERE root_domain = ?`).bind(clean).run();
  return json({ ok: true, removed: clean });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (!pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    try {
      // Public Arena APIs
      if (pathname === '/api/arena/items' && request.method === 'GET') {
        return await handleListArena(request, env);
      }
      if (pathname === '/api/arena/items' && request.method === 'POST') {
        return await handleCreateSubmission(request, env);
      }

      const voteMatch = pathname.match(/^\/api\/arena\/items\/([a-z0-9-]+)\/vote$/i);
      if (voteMatch && request.method === 'POST') {
        return await handleToggleVote(voteMatch[1], request, env);
      }

      const commentsMatch = pathname.match(/^\/api\/arena\/items\/([a-z0-9-]+)\/comments$/i);
      if (commentsMatch && request.method === 'GET') {
        return await handleListComments(commentsMatch[1], env);
      }
      if (commentsMatch && request.method === 'POST') {
        return await handleCreateComment(commentsMatch[1], request, env);
      }

      const reportMatch = pathname.match(/^\/api\/arena\/items\/([a-z0-9-]+)\/report$/i);
      if (reportMatch && request.method === 'POST') {
        return await handleReportSubmission(reportMatch[1], request, env);
      }

      // Admin Moderation APIs
      if (pathname === '/api/admin/arena/overview' && request.method === 'GET') {
        return await handleAdminOverview(request, env);
      }

      const adminActionMatch = pathname.match(/^\/api\/admin\/arena\/items\/([a-z0-9-]+)\/action$/i);
      if (adminActionMatch && request.method === 'POST') {
        return await handleAdminItemAction(adminActionMatch[1], request, env);
      }

      if (pathname === '/api/admin/arena/banned-domains' && request.method === 'POST') {
        return await handleAdminAddBannedDomain(request, env);
      }

      const adminUnbanMatch = pathname.match(/^\/api\/admin\/arena\/banned-domains\/(.+)$/);
      if (adminUnbanMatch && request.method === 'DELETE') {
        return await handleAdminRemoveBannedDomain(adminUnbanMatch[1], request, env);
      }

      return json({ error: '지원하지 않는 API 경로입니다.' }, 404);
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'worker_api_error',
          path: pathname,
          method: request.method,
          error: err instanceof Error ? err.message : String(err),
        })
      );
      return json({ error: '서버 처리 중 오류가 발생했습니다.' }, 500);
    }
  },
};
