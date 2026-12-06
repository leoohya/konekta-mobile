// Unit tests for src/lib/coingecko.ts. Run with:
//   npx tsx --test src/lib/__tests__/coingecko.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseRates, fetchRates, formatUsd, formatIdrPrice, formatChange24h, type Rates } from '../coingecko';

const SAMPLE = {
  solana: { idr: 1047905, usd: 56.99, usd_24h_change: -3.42 },
  'usd-coin': { idr: 18377.06, usd: 1.0, usd_24h_change: 0.01 },
};

describe('parseRates', () => {
  it('parses a valid simple/price response', () => {
    const r: Rates = parseRates(SAMPLE, 1796520000000);
    assert.equal(r.solIdr, 1047905);
    assert.equal(r.solUsd, 56.99);
    assert.equal(r.solUsdChange24h, -3.42);
    assert.equal(r.usdcIdr, 18377.06);
    assert.equal(r.usdcUsd, 1.0);
    assert.equal(r.fetchedAt, 1796520000000);
  });
  it('tolerates a missing 24h change (null, not a crash)', () => {
    const r = parseRates({ solana: { idr: 1, usd: 2 }, 'usd-coin': { idr: 3, usd: 4 } });
    assert.equal(r.solUsdChange24h, null);
    assert.equal(r.usdcUsdChange24h, null);
  });
  it('throws on an unrecognized shape', () => {
    assert.throws(() => parseRates({}), /Unrecognized CoinGecko price format/);
    assert.throws(() => parseRates({ solana: { idr: 1 } }), /Unrecognized CoinGecko price format/);
    assert.throws(() => parseRates(null), /Unrecognized CoinGecko price format/);
  });
});

describe('fetchRates', () => {
  it('returns parsed rates from a stubbed fetch', async () => {
    const stub = (async () => ({ status: 200, ok: true, json: async () => SAMPLE })) as unknown as typeof fetch;
    const r = await fetchRates(stub);
    assert.equal(r.solUsd, 56.99);
  });
  it('retries a 429 then succeeds', async () => {
    let calls = 0;
    const stub = (async () => {
      calls += 1;
      if (calls === 1) return { status: 429, ok: false, json: async () => ({}) };
      return { status: 200, ok: true, json: async () => SAMPLE };
    }) as unknown as typeof fetch;
    const r = await fetchRates(stub);
    assert.equal(calls, 2);
    assert.equal(r.solIdr, 1047905);
  });
  it('throws after repeated failures', async () => {
    const stub = (async () => ({ status: 429, ok: false, json: async () => ({}) })) as unknown as typeof fetch;
    await assert.rejects(() => fetchRates(stub), /CoinGecko busy/);
  });
});

describe('formatters', () => {
  it('formats USD, IDR and 24h changes', () => {
    assert.equal(formatUsd(56.99), '$56.99');
    assert.equal(formatUsd(1), '$1.00');
    assert.equal(formatIdrPrice(1047905), 'Rp1.047.905');
    assert.equal(formatIdrPrice(18377.06), 'Rp18.377');
    assert.equal(formatChange24h(-3.42), '-3.42%');
    assert.equal(formatChange24h(2.5), '+2.50%');
    assert.equal(formatChange24h(null), null);
  });
});
