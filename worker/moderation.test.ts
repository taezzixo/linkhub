import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBanTargetDomain,
  suggestCategoryByUrl,
  validateSubmissionInput,
} from './moderation.ts';

test('도박·성인·사칭 불법 키워드가 포함된 제출은 자동 1차 필터에서 차단한다', () => {
  const gambling = validateSubmissionInput({
    title: '안전 놀이터 추천 모음',
    url: 'https://good-look.example/',
    category: '재미·콘텐츠',
    summary: '최신 스포츠 배팅 정보 공유 사이트입니다.',
    makerName: 'tester',
  });
  assert.equal(gambling.ok, false);

  const adult = validateSubmissionInput({
    title: '무료 19금 커뮤니티',
    url: 'https://example.com/test',
    category: '재미·콘텐츠',
    summary: '성인 콘텐츠를 모아둔 사이트입니다.',
    makerName: 'tester',
  });
  assert.equal(adult.ok, false);

  const apiEndpoint = validateSubmissionInput({
    title: '공공 API',
    url: 'https://apis.data.go.kr/1360000/test?serviceKey=abc',
    category: '대시보드·데이터',
    summary: '공공데이터 직접 호출 엔드포인트 테스트',
    makerName: 'tester',
  });
  assert.equal(apiEndpoint.ok, false);
});

test('정상 HTTPS 사이트는 자동 보안 필터를 통과해 정규화된다', () => {
  const ok = validateSubmissionInput({
    title: '로이의 개발 티스토리',
    url: 'https://roy-dev.tistory.com/?utm_source=twitter',
    category: '티스토리·블로그',
    summary: '클라우드플레어와 공공데이터 대시보드 제작기를 정리하는 블로그입니다.',
    makerName: '로이',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.clean.normalizedUrl, 'https://roy-dev.tistory.com');
    assert.equal(ok.clean.banKey, 'roy-dev.tistory.com');
  }
});

test('공유 호스팅 플랫폼은 서브도메인만 밴하고 독립 도메인은 루트 도메인을 밴한다', () => {
  assert.equal(getBanTargetDomain('spam-blog.tistory.com'), 'spam-blog.tistory.com');
  assert.equal(getBanTargetDomain('bad-app.workers.dev'), 'bad-app.workers.dev');
  assert.equal(getBanTargetDomain('sub.evil-casino.xyz'), 'evil-casino.xyz');
  assert.equal(getBanTargetDomain('sub.bad-phish.co.kr'), 'bad-phish.co.kr');
});

test('티스토리·벨로그·노션 URL은 자동으로 티스토리·블로그 카테고리를 추천한다', () => {
  assert.equal(suggestCategoryByUrl('https://myblog.tistory.com/'), '티스토리·블로그');
  assert.equal(suggestCategoryByUrl('https://velog.io/@dev'), '티스토리·블로그');
  assert.equal(suggestCategoryByUrl('https://home.midas-box.com/'), '대시보드·데이터');
});
