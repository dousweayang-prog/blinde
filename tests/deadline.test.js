import { test } from 'node:test';
import assert from 'node:assert/strict';
import { raceSignal, withTimeout } from '../api/_lib/deadline.js';

test('une promesse qui ne répond jamais est abandonnée au délai', async () => {
  const controller = new AbortController();
  const pending = raceSignal(new Promise(() => {}), controller.signal);
  controller.abort(new DOMException('délai', 'TimeoutError'));
  await assert.rejects(pending, { name: 'TimeoutError' });
});

test('un signal déjà expiré refuse tout de suite', async () => {
  await assert.rejects(raceSignal(Promise.resolve('ok'), AbortSignal.abort()), { name: 'AbortError' });
});

test('le résultat et l’erreur d’origine sont transmis', async () => {
  const { signal } = new AbortController();
  assert.equal(await raceSignal(Promise.resolve('ok'), signal), 'ok');
  await assert.rejects(raceSignal(Promise.reject(new Error('dns')), signal), /dns/);
});

test('le délai global interrompt aussi une requête', () => {
  const controller = new AbortController();
  const signal = withTimeout(controller.signal, 60_000);
  assert.equal(signal.aborted, false);
  controller.abort();
  assert.equal(signal.aborted, true);
});
