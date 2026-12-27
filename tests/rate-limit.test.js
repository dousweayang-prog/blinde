import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { checkRateLimit, rateLimitKey } from '../api/_lib/rate-limit.js';

const MINUTE = 60_000;
const START = 1_000 * MINUTE;
const saved = {
  fetch: globalThis.fetch,
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
};

const restoreEnv = (name, value) => {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
};

beforeEach(() => {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
});

afterEach(() => {
  globalThis.fetch = saved.fetch;
  restoreEnv('UPSTASH_REDIS_REST_URL', saved.url);
  restoreEnv('UPSTASH_REDIS_REST_TOKEN', saved.token);
});

function mockUpstash(respond) {
  process.env.UPSTASH_REDIS_REST_URL = 'https://redis.test';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'jeton-de-test';
  globalThis.fetch = async () => respond();
}

async function callTimes(times, ip, now) {
  let last;
  for (let i = 0; i < times; i++) last = await checkRateLimit(ip, now);
  return last;
}

test('sans Upstash : 10 analyses par minute, puis refus', async () => {
  assert.deepEqual(await callTimes(10, '8.8.8.8', START), { allowed: true, remaining: 0, retryAfter: 60 });
  assert.equal((await checkRateLimit('8.8.8.8', START + 45_000)).allowed, false);
  assert.equal((await checkRateLimit('8.8.8.8', START + 45_000)).retryAfter, 15);
  assert.equal((await checkRateLimit('1.1.1.1', START)).allowed, true, 'autre IP non affectée');
  assert.equal((await checkRateLimit('8.8.8.8', START + MINUTE)).allowed, true, 'minute suivante');
});

test('avec Upstash : le compteur partagé décide', async () => {
  let result = 10;
  mockUpstash(() => Response.json([{ result }, { result: 1 }]));
  assert.equal((await checkRateLimit('8.8.4.4', START)).allowed, true);
  result = 11;
  assert.equal((await checkRateLimit('8.8.4.4', START)).allowed, false);
});

test('Upstash en panne ou en erreur : la limite en mémoire prend le relais', async (t) => {
  t.mock.method(console, 'error', () => {});
  const failures = [
    () => { throw new Error('réseau'); },
    () => new Response('', { status: 500 }),
    () => Response.json([{ error: 'ERR quota' }, { error: 'ERR quota' }]),
  ];
  for (const [index, failure] of failures.entries()) {
    mockUpstash(failure);
    const now = START + (10 + index) * MINUTE;
    assert.equal((await callTimes(10, '9.9.9.9', now)).allowed, true);
    assert.equal((await checkRateLimit('9.9.9.9', now)).allowed, false);
  }
});

test('IPv6 : limite par bloc /64, IPv4 encapsulée traitée comme IPv4', () => {
  assert.equal(rateLimitKey('2a01:db8:1:2::1'), '2a01:db8:1:2::/64');
  assert.equal(rateLimitKey('2A01:0db8:0001:0002:ffff:1:2:3'), '2a01:db8:1:2::/64');
  assert.equal(rateLimitKey('2a01::1'), '2a01:0:0:0::/64');
  assert.equal(rateLimitKey('::1'), '0:0:0:0::/64');
  assert.equal(rateLimitKey('::ffff:8.8.8.8'), '8.8.8.8');
  assert.equal(rateLimitKey('8.8.8.8'), '8.8.8.8');
  assert.equal(rateLimitKey('unknown'), 'unknown');
});
