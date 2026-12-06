// Konekta Mobile — CoinGecko public API (no key, no account).
// Live prices drive every fiat conversion in the app: the Balance tab price
// display, the Merchant Mode bill conversion, and the 60-second rate lock.
// The track rules require CoinGecko data to be CORE to the product and
// attributed wherever shown — see the "Data by CoinGecko" labels in the UI.
// NEVER add an API key here: the track disqualifies entries with a leaked key,
// and anything bundled in an APK can be extracted.

import { COINGECKO_PRICE_URL } from './pay';

export interface Rates {
  solIdr: number;
  solUsd: number;
  solUsdChange24h: number | null;
  usdcIdr: number;
  usdcUsd: number;
  usdcUsdChange24h: number | null;
  fetchedAt: number; // epoch ms
}

export interface RawPriceResponse {
  solana?: { idr?: unknown; usd?: unknown; usd_24h_change?: unknown };
  'usd-coin'?: { idr?: unknown; usd?: unknown; usd_24h_change?: unknown };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Parse a simple/price response into Rates. Throws on an unrecognized shape. */
export function parseRates(data: unknown, fetchedAt = Date.now()): Rates {
  const d = (data ?? {}) as RawPriceResponse;
  const sol = d.solana;
  const usdc = d['usd-coin'];
  if (
    !sol ||
    typeof sol.idr !== 'number' ||
    typeof sol.usd !== 'number' ||
    !usdc ||
    typeof usdc.idr !== 'number' ||
    typeof usdc.usd !== 'number'
  ) {
    throw new Error('Unrecognized CoinGecko price format.');
  }
  const change = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return {
    solIdr: sol.idr,
    solUsd: sol.usd,
    solUsdChange24h: change(sol.usd_24h_change),
    usdcIdr: usdc.idr,
    usdcUsd: usdc.usd,
    usdcUsdChange24h: change(usdc.usd_24h_change),
    fetchedAt,
  };
}

/** Fetch live SOL/USDC prices (IDR + USD + 24h change) from the public API. */
export async function fetchRates(fetchFn: typeof fetch = fetch): Promise<Rates> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetchFn(COINGECKO_PRICE_URL);
      if (res.status === 429 || res.status >= 500) {
        lastError = new Error(`CoinGecko busy (HTTP ${res.status}).`);
        await sleep(800 * (attempt + 1));
        continue;
      }
      if (!res.ok) throw new Error(`CoinGecko failed (HTTP ${res.status}).`);
      const data = await res.json();
      return parseRates(data);
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
      if (attempt < 2) await sleep(800 * (attempt + 1));
    }
  }
  throw lastError ?? new Error('Failed to fetch the price from CoinGecko.');
}

/** Format a USD price: 56.99 -> "$56.99". */
export function formatUsd(value: number): string {
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Format an IDR price: 1047905 -> "Rp1.047.905" (Indonesian separators). */
export function formatIdrPrice(value: number): string {
  const rounded = Math.round(value);
  return `Rp${String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

/** Format a 24h change: -3.42 -> "-3.42%"; null -> null (unknown). */
export function formatChange24h(change: number | null): string | null {
  if (change === null || change === undefined) return null;
  const sign = change > 0 ? '+' : '';
  return `${sign}${change.toFixed(2)}%`;
}
