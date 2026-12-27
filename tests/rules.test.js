import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../lib/analyze.js';
import { auditCsp } from '../lib/csp-parser.js';

const statusOf = (report, id) => report.results.find((r) => r.id === id).status;

const SECURE_HEADERS = {
  'content-security-policy': "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  'strict-transport-security': 'max-age=63072000; includeSubDomains; preload',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=()',
};

test('un site bien configuré obtient A+', () => {
  const report = analyze({
    headers: SECURE_HEADERS,
    cookies: ['session=abc; Path=/; Secure; HttpOnly; SameSite=Lax'],
    isHttps: true,
    httpsRedirect: { reachable: true, status: 301, redirectsToHttps: true },
  });
  assert.equal(report.grade, 'A+');
  assert.equal(report.score, 100);
  assert.equal(report.counts.fail, 0);
});

test('un site sans aucun en-tête obtient F', () => {
  const report = analyze({ headers: {}, isHttps: true, httpsRedirect: { reachable: true, status: 200, redirectsToHttps: false } });
  assert.equal(report.grade, 'F');
  assert.equal(statusOf(report, 'csp'), 'fail');
  assert.equal(statusOf(report, 'https'), 'fail');
});

test('les noms d’en-têtes sont insensibles à la casse', () => {
  const report = analyze({ headers: { 'X-Content-Type-Options': 'nosniff' } });
  assert.equal(statusOf(report, 'nosniff'), 'pass');
});

test('HSTS : max-age trop court ou nul', () => {
  assert.equal(statusOf(analyze({ headers: { 'strict-transport-security': 'max-age=3600' } }), 'hsts'), 'warn');
  assert.equal(statusOf(analyze({ headers: { 'strict-transport-security': 'max-age=0' } }), 'hsts'), 'fail');
});

test('CSP : unsafe-inline sans nonce est signalé, avec nonce il est ignoré', () => {
  const weak = auditCsp("default-src 'self'; script-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'");
  assert.ok(weak.issues.some((i) => i.includes('unsafe-inline')));

  const nonce = auditCsp("script-src 'nonce-abc123' 'unsafe-inline' 'strict-dynamic'; object-src 'none'; base-uri 'none'");
  assert.equal(nonce.issues.length, 0);
});

test('CSP : joker et schémas larges dans script-src', () => {
  const { issues } = auditCsp("script-src * https:; object-src 'none'; base-uri 'self'");
  assert.equal(issues.length, 2);
});

test('CSP report-only seule = avertissement', () => {
  const report = analyze({ headers: { 'content-security-policy-report-only': "default-src 'self'" } });
  assert.equal(statusOf(report, 'csp'), 'warn');
});

test('clickjacking : frame-ancestors ou X-Frame-Options', () => {
  assert.equal(statusOf(analyze({ headers: { 'content-security-policy': "frame-ancestors 'none'" } }), 'framing'), 'pass');
  assert.equal(statusOf(analyze({ headers: { 'x-frame-options': 'sameorigin' } }), 'framing'), 'pass');
  assert.equal(statusOf(analyze({ headers: { 'x-frame-options': 'ALLOW-FROM https://a.com' } }), 'framing'), 'warn');
  assert.equal(statusOf(analyze({ headers: {} }), 'framing'), 'fail');
});

test('cookies : Secure manquant = échec, HttpOnly manquant = avertissement', () => {
  assert.equal(statusOf(analyze({ cookies: ['id=1; HttpOnly; SameSite=Lax'] }), 'cookies'), 'fail');
  assert.equal(statusOf(analyze({ cookies: ['id=1; Secure; SameSite=Lax'] }), 'cookies'), 'warn');
  assert.equal(statusOf(analyze({ cookies: [] }), 'cookies'), 'skip');
});

test('fuites : version du serveur et X-Powered-By', () => {
  const report = analyze({ headers: { server: 'Apache/2.4.29 (Ubuntu)', 'x-powered-by': 'PHP/7.4.3' } });
  const result = report.results.find((r) => r.id === 'disclosure');
  assert.equal(result.status, 'warn');
  assert.equal(result.details.length, 2);
  assert.equal(statusOf(analyze({ headers: { server: 'cloudflare' } }), 'disclosure'), 'pass');
});

test('CORS : * avec credentials = échec', () => {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-credentials': 'true' };
  assert.equal(statusOf(analyze({ headers }), 'cors'), 'fail');
  assert.equal(statusOf(analyze({ headers: {} }), 'cors'), 'skip');
});

test('mode collé : la redirection HTTPS n’est pas comptée', () => {
  assert.equal(statusOf(analyze({ headers: {}, isHttps: null, httpsRedirect: null }), 'https'), 'skip');
});

test('chaque règle fournit un correctif pour chaque plateforme', async () => {
  const { rules } = await import('../lib/rules/index.js');
  const { PLATFORMS } = await import('../lib/fixes.js');
  for (const rule of rules) {
    for (const platform of PLATFORMS) {
      assert.equal(typeof rule.fixes[platform.id], 'string', `${rule.id} / ${platform.id}`);
    }
  }
});
