import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTargetUrl, assertPublicUrl, isPublicIp, UnsafeUrlError } from '../api/_lib/ssrf.js';

test('IP publiques acceptées, privées refusées', () => {
  for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111', '2a00:1450:4007:80e::200e', '2001:4860:4860::8888']) assert.equal(isPublicIp(ip), true, ip);
  for (const ip of [
    '127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254',
    '100.64.0.1', '0.0.0.0', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1',
    // IPv4 privée cachée dans une IPv6 : 6to4, NAT64, compatible, Teredo
    '2002:7f00:1::', '2002:a9fe:a9fe::', '64:ff9b::7f00:1', '64:ff9b:1::1', '::7f00:1', '2001:0:7f00:1::',
    '2001:db8::1', '3fff::1', 'fec0::1', 'ff02::1', '192.88.99.1',
  ]) {
    assert.equal(isPublicIp(ip), false, ip);
  }
});

test('schémas, ports et identifiants interdits', () => {
  for (const url of [
    'file:///etc/passwd', 'ftp://exemple.com', 'gopher://exemple.com', 'javascript:alert(1)',
    'https://exemple.com:8080', 'http://user:pass@exemple.com', 'http://localhost',
    'http://app.internal', 'http://intranet', '',
  ]) {
    assert.throws(() => parseTargetUrl(url), UnsafeUrlError, url);
  }
});

test('IP en dur et encodages détournés refusés', () => {
  for (const url of [
    'http://127.0.0.1', 'http://2130706433', 'http://0x7f.0.0.1', 'http://0177.0.0.1',
    'http://[::1]', 'http://[2002:7f00:1::]', 'http://[64:ff9b:1::1]', 'http://[::ffff:127.0.0.1]', 'http://169.254.169.254/latest/meta-data/',
  ]) {
    assert.throws(() => parseTargetUrl(url), UnsafeUrlError, url);
  }
});

test('ajoute https:// si le schéma manque', () => {
  assert.equal(parseTargetUrl('exemple.com').href, 'https://exemple.com/');
  assert.equal(parseTargetUrl('http://exemple.com/page#ancre').href, 'http://exemple.com/page');
});

test('un délai dépassé n’est pas présenté comme un domaine introuvable', async () => {
  const signal = AbortSignal.abort(new DOMException('délai', 'TimeoutError'));
  await assert.rejects(() => assertPublicUrl('https://exemple.com', signal), { name: 'TimeoutError' });
});

test('un domaine qui résout vers localhost est refusé', async () => {
  await assert.rejects(() => assertPublicUrl('http://localhost.'), UnsafeUrlError);
});
