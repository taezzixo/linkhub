import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const ROOT = process.cwd();
const DIST_DIR = resolve(ROOT, 'dist');
const DATA_DIR = resolve(ROOT, 'public/data');
const SITE_URL = (process.env.SITE_URL || 'https://linkhub.midas-box.com').replace(/\/$/, '');

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function injectMeta(template, { title, description, canonicalPath, noscriptBody }) {
  const canonicalUrl = `${SITE_URL}${canonicalPath}`;
  let html = template
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escHtml(title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
      `<meta name="description" content="${escHtml(description)}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:title" content="${escHtml(title)}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:description" content="${escHtml(description)}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:url" content="${escHtml(canonicalUrl)}" />`
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/,
      `<link rel="canonical" href="${escHtml(canonicalUrl)}" />`
    );

  if (noscriptBody) {
    html = html.replace(
      '<div id="root"></div>',
      `<div id="root"></div><noscript>${noscriptBody}</noscript>`
    );
  }
  return html;
}

async function writePage(relPath, html) {
  const fullPath = resolve(DIST_DIR, relPath);
  await mkdir(dirname(fullPath), { recursive: true });
  await writeFile(fullPath, html, 'utf8');
}

async function main() {
  const template = await readFile(resolve(DIST_DIR, 'index.html'), 'utf8');
  const life = JSON.parse(await readFile(resolve(DATA_DIR, 'curated-life.json'), 'utf8'));
  const builder = JSON.parse(await readFile(resolve(DATA_DIR, 'curated-builder.json'), 'utf8'));
  const recipesData = JSON.parse(await readFile(resolve(DATA_DIR, 'recipes.json'), 'utf8'));

  const allItems = [...life.items, ...builder.items];
  const urls = ['/'];

  // 1. 구역 허브 정적 SEO 페이지
  const zonePages = [
    {
      path: '/life',
      file: 'life/index.html',
      title: '생활·공공 공식 링크 모음 · 링크허브 (LinkHub)',
      description:
        '정부24, 홈택스, 청약홈, 실거래가, 등기부등본과 무가입 무료 웹 도구를 공식 도메인만 검증해 모은 링크허브 생활·공공 구역입니다.',
      items: life.items,
    },
    {
      path: '/builder',
      file: 'builder/index.html',
      title: '공식 API 신청 & 빌더 도구 허브 · 링크허브 (LinkHub)',
      description:
        '공공데이터포털, 기상청, 청약홈, 카카오·네이버·AI API 공식 신청 다이렉트 링크와 개발·디자인 무료 도구를 안전하게 모았습니다.',
      items: builder.items,
    },
  ];

  for (const zp of zonePages) {
    const listHtml = zp.items
      .map(
        (it) =>
          `<li><a href="/r/${escHtml(it.id)}">${escHtml(it.name)}</a> — ${escHtml(it.summary)} (${escHtml(it.officialDomain)})</li>`
      )
      .join('');
    await writePage(
      zp.file,
      injectMeta(template, {
        title: zp.title,
        description: zp.description,
        canonicalPath: zp.path,
        noscriptBody: `<main><h1>${escHtml(zp.title)}</h1><p>${escHtml(zp.description)}</p><ul>${listHtml}</ul></main>`,
      })
    );
    urls.push(zp.path);
  }

  // 1-b. 사이트 랭킹 아레나 정적 SEO 페이지
  const arenaTitle = '사이트 랭킹 아레나 · 링크허브 (LinkHub)';
  const arenaDesc =
    '직접 만든 대시보드, 티스토리 블로그, 무료 웹 도구, AI 서비스를 올리고 주간·월간 랭킹과 대중의 피드백을 받아보는 링크허브 사이트 랭킹 아레나입니다.';
  await writePage(
    'arena/index.html',
    injectMeta(template, {
      title: arenaTitle,
      description: arenaDesc,
      canonicalPath: '/arena',
      noscriptBody: `<main><h1>${escHtml(arenaTitle)}</h1><p>${escHtml(arenaDesc)}</p></main>`,
    })
  );
  urls.push('/arena');

  // 2. 개별 항목 상세 페이지 (/r/<id>)
  for (const item of allItems) {
    const path = `/r/${item.id}`;
    const kindHint = item.kind === 'api-apply' ? '공식 API 신청 바로가기' : '공식 사이트 바로가기';
    await writePage(
      `r/${item.id}/index.html`,
      injectMeta(template, {
        title: `${item.name} — ${kindHint} · 링크허브`,
        description: `${item.summary} (${item.provider} · 공식 도메인 ${item.officialDomain})`,
        canonicalPath: path,
        noscriptBody: `<main><h1>${escHtml(item.name)}</h1><p>${escHtml(item.summary)}</p><p>제공처: ${escHtml(item.provider)} (${escHtml(item.officialDomain)})</p><p><a href="${escHtml(item.targetUrl)}" rel="noopener noreferrer">${escHtml(kindHint)}</a></p></main>`,
      })
    );
    urls.push(path);
  }

  // 3. 레시피 페이지 (/recipe/<id>)
  for (const recipe of recipesData.recipes) {
    const path = `/recipe/${recipe.id}`;
    await writePage(
      `recipe/${recipe.id}/index.html`,
      injectMeta(template, {
        title: `${recipe.title} · 링크허브 조합 레시피`,
        description: recipe.subtitle,
        canonicalPath: path,
        noscriptBody: `<main><h1>${escHtml(recipe.title)}</h1><p>${escHtml(recipe.subtitle)}</p></main>`,
      })
    );
    urls.push(path);
  }

  // 4. sitemap.xml 생성
  const today = new Date().toISOString().slice(0, 10);
  const sitemapXml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls
      .map(
        (u) =>
          `  <url><loc>${escHtml(SITE_URL + u)}</loc><lastmod>${today}</lastmod></url>`
      )
      .join('\n') +
    `\n</urlset>\n`;

  await writeFile(resolve(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf8');
  console.log(`[prerender] 완료: 정적 SEO 페이지 ${urls.length - 1}개 + sitemap.xml (${SITE_URL})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
