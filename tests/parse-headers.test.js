import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRawHeaders } from '../lib/parse-headers.js';

test('lit une sortie de curl -I', () => {
  const { headers, cookies } = parseRawHeaders(
    'HTTP/2 200\r\nContent-Type: text/html\r\nSet-Cookie: a=1; Secure\r\nset-cookie: b=2\r\nX-Frame-Options: DENY\r\n',
  );
  assert.equal(headers['content-type'], 'text/html');
  assert.equal(headers['x-frame-options'], 'DENY');
  assert.deepEqual(cookies, ['a=1; Secure', 'b=2']);
  assert.equal('http/2 200' in headers, false);
});

test('fusionne les en-têtes répétés', () => {
  const { headers } = parseRawHeaders('Vary: Accept\nVary: Origin');
  assert.equal(headers.vary, 'Accept, Origin');
});

test('ignore les lignes invalides et ne pollue pas les prototypes', () => {
  const { headers } = parseRawHeaders('pas un en-tête\n__proto__: x\nconstructor: y');
  assert.equal(Object.getPrototypeOf(headers), null);
  assert.equal({}.polluted, undefined);
  assert.equal(headers.__proto__, 'x');
});
