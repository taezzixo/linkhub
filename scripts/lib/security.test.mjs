import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isOfficialDomain,
  isSuspiciousRedirect,
  validateLinkUrl,
} from './security.mjs';

test('HTTPS가 아닌 링크와 인증 정보가 포함된 링크를 차단한다', () => {
  assert.equal(validateLinkUrl('http://www.gov.kr/').ok, false);
  assert.equal(validateLinkUrl('javascript:alert(1)').ok, false);
  assert.equal(validateLinkUrl('https://user:pass@www.gov.kr/').ok, false);
});

test('보안 원칙상 API 실제 호출 엔드포인트와 키 쿼리를 차단한다', () => {
  assert.equal(
    validateLinkUrl('https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst', {
      kind: 'api-apply',
    }).ok,
    false
  );
  assert.equal(
    validateLinkUrl('https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1', {
      kind: 'api-apply',
    }).ok,
    false
  );
  assert.equal(
    validateLinkUrl('https://www.data.go.kr/data/15084084/openapi.do?serviceKey=SECRET123', {
      kind: 'api-apply',
    }).ok,
    false
  );
  assert.equal(
    validateLinkUrl('https://example.com/api/v1/items', { kind: 'api-apply' }).ok,
    false
  );
});

test('공식 API 신청 페이지와 정부 포털은 정상 통과 및 공식 도메인으로 검증한다', () => {
  const res1 = validateLinkUrl('https://www.data.go.kr/data/15084084/openapi.do', {
    kind: 'api-apply',
  });
  assert.equal(res1.ok, true);
  assert.equal(res1.domainVerified, true);

  const res2 = validateLinkUrl('https://developers.kakao.com/', { kind: 'api-apply' });
  assert.equal(res2.ok, true);
  assert.equal(res2.domainVerified, true);

  assert.equal(isOfficialDomain('sub.molit.go.kr'), true);
  assert.equal(isOfficialDomain('unknown-phishing.example'), false);
});

test('다른 루트 도메인으로 리다이렉트되면 의심 리다이렉트로 탐지한다', () => {
  assert.equal(
    isSuspiciousRedirect('https://www.gov.kr/', 'https://plus.gov.kr/portal/main'),
    false
  );
  assert.equal(
    isSuspiciousRedirect('https://www.gov.kr/', 'https://fake-gov-check.xyz/login'),
    true
  );
});
