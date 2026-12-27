// Délai global d'une analyse : redirections, replis HEAD → GET et DNS compris.

/** Signal qui expire au bout de `ms`, ou dès que le délai global expire. */
export function withTimeout(deadline, ms) {
  return AbortSignal.any([deadline, AbortSignal.timeout(ms)]);
}

/**
 * Attend une promesse, mais abandonne dès que le signal expire.
 * Utile pour le DNS, que Node ne sait pas interrompre lui-même.
 */
export function raceSignal(promise, signal) {
  // évite un rejet non géré si la promesse échoue après l'abandon
  promise.catch(() => {});
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}
