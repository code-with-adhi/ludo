const UINT32_RANGE = 0x100000000;
const ACCEPT_LIMIT = Math.floor(UINT32_RANGE / 6) * 6;

/** @returns {number} */
export function rollDie() {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== 'function') {
    throw new Error('A cryptographically secure random number generator is unavailable.');
  }

  const sample = new Uint32Array(1);
  do {
    cryptoApi.getRandomValues(sample);
  } while (sample[0] >= ACCEPT_LIMIT);

  return (sample[0] % 6) + 1;
}
