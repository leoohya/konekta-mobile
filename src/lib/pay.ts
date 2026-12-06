// Konekta Mobile — pure functions (no dependencies, no React Native APIs).
// Faithful TypeScript port of the Konekta web app's lib/pay.js (~/workspace/konekta/).
// Nothing here touches the network, a wallet, or any secret.
// Two adaptations for React Native: query strings are hand-rolled (no
// URLSearchParams) and dates are formatted manually (no Intl).

export const DEVNET_RPC = 'https://api.devnet.solana.com';
export const USDC_MINT = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'; // Circle USDC devnet, verified via Circle docs + devnet RPC (6 decimals)
export const MAINNET_USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'; // Circle USDC mainnet, verified via mainnet RPC (6 decimals, supply ~8.02B USDC)
export const USDC_DECIMALS = 6;
export const SOL_DECIMALS = 9;
export const LAMPORTS_PER_SOL = 1_000_000_000n;

// ------------------------------------------------------------- networks ---
// Single source of truth for networks (used by the app + tests).
// Devnet & testnet = testing networks (free tokens, no value);
// mainnet = REAL MONEY (real transactions, cannot be reversed).
// USDC on testnet: Circle does NOT issue USDC on the Solana Testnet cluster —
// Circle's official list (updated 11 Nov 2026) names only "Solana Devnet" for
// testing, and the testnet RPC rejects the devnet mint ("Invalid param: not a
// Token mint", checked 6 Dec 2026). So testnet in this app is SOL-only
// (usdcMint null, usdcSupported false) — never guess a mint.
export type NetworkId = 'devnet' | 'testnet' | 'mainnet';

export interface NetworkConfig {
  id: NetworkId;
  label: string;
  rpc: string;
  cluster: string; // MWA chain cluster / Phantom cluster name
  explorerCluster: string; // ?cluster= param for Solana Explorer
  usdcMint: string | null;
  usdcSupported: boolean;
  isMainnet: boolean;
  faucetUrl: string | null;
  faucetHint: string;
}

export const NETWORKS: Record<NetworkId, NetworkConfig> = {
  devnet: {
    id: 'devnet',
    label: 'Devnet',
    rpc: 'https://api.devnet.solana.com',
    cluster: 'devnet',
    explorerCluster: 'devnet',
    usdcMint: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
    usdcSupported: true,
    isMainnet: false,
    faucetUrl: 'https://faucet.solana.com',
    faucetHint: 'Free SOL: faucet.solana.com — choose the Devnet network.',
  },
  testnet: {
    id: 'testnet',
    label: 'Testnet',
    rpc: 'https://api.testnet.solana.com',
    cluster: 'testnet',
    explorerCluster: 'testnet',
    usdcMint: null, // Circle does not issue USDC on Solana Testnet
    usdcSupported: false,
    isMainnet: false,
    faucetUrl: 'https://faucet.solana.com',
    faucetHint:
      'Free SOL: faucet.solana.com — choose the Testnet network. USDC is not available on Testnet (Circle only issues USDC on Devnet for testing).',
  },
  mainnet: {
    id: 'mainnet',
    label: 'Mainnet',
    rpc: 'https://api.mainnet-beta.solana.com',
    cluster: 'mainnet-beta',
    explorerCluster: 'mainnet-beta',
    usdcMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    usdcSupported: true,
    isMainnet: true,
    faucetUrl: null,
    faucetHint: 'No faucet on Mainnet — SOL must be bought or transferred from another wallet.',
  },
};
export const NETWORK_IDS: NetworkId[] = ['devnet', 'testnet', 'mainnet'];
export const DEFAULT_NETWORK_ID: NetworkId = 'devnet';

/** True when the id is one of devnet/testnet/mainnet. */
export function isValidNetworkId(id: unknown): id is NetworkId {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(NETWORKS, id);
}

/** Get a network config; unknown id -> devnet (never mainnet). */
export function getNetwork(id: unknown): NetworkConfig {
  return isValidNetworkId(id) ? NETWORKS[id] : NETWORKS[DEFAULT_NETWORK_ID];
}

// ---------------------------------------------------------------- base58 ---
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_MAP = new Map([...BASE58_ALPHABET].map((c, i) => [c, i]));

/** Decode a base58 string to bytes. Throws on any character outside the alphabet. */
export function base58Decode(str: string): Uint8Array {
  if (typeof str !== 'string' || str.length === 0) throw new Error('empty');
  let num = 0n;
  for (const ch of str) {
    const v = BASE58_MAP.get(ch);
    if (v === undefined) throw new Error(`invalid base58 character: ${ch}`);
    num = num * 58n + BigInt(v);
  }
  const bytes: number[] = [];
  while (num > 0n) {
    bytes.push(Number(num & 0xffn));
    num >>= 8n;
  }
  // leading '1's are leading zero bytes
  let leading = 0;
  for (const ch of str) {
    if (ch === '1') leading++;
    else break;
  }
  const out = new Uint8Array(leading + bytes.length);
  for (let i = 0; i < bytes.length; i++) out[leading + i] = bytes[bytes.length - 1 - i];
  return out;
}

/** Encode bytes to a base58 string (mirror of base58Decode). */
export function base58Encode(bytes: Uint8Array): string {
  if (!(bytes instanceof Uint8Array)) throw new Error('input must be a Uint8Array');
  let num = 0n;
  for (const b of bytes) num = (num << 8n) + BigInt(b);
  let out = '';
  while (num > 0n) {
    out = BASE58_ALPHABET[Number(num % 58n)] + out;
    num /= 58n;
  }
  // leading zero bytes become leading '1's
  for (const b of bytes) {
    if (b === 0) out = '1' + out;
    else break;
  }
  return out;
}

/** True when the string is a valid Solana address (base58, 32 bytes). */
export function isValidAddress(str: unknown): boolean {
  try {
    return typeof str === 'string' && base58Decode(str).length === 32;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- amounts --
const AMOUNT_RE = /^(0|[1-9][0-9]*)(\.[0-9]+)?$/;

export interface ValidateAmountResult {
  ok: boolean;
  error?: string;
  normalized?: string;
}

/**
 * Validate a decimal amount string.
 * Rules (Solana Pay spec): no sign, no scientific notation, leading 0 required
 * below 1, at most maxDecimals fractional digits.
 */
export function validateAmount(str: unknown, maxDecimals: number, opts: { allowZero?: boolean } = {}): ValidateAmountResult {
  const allowZero = opts.allowZero === true;
  if (typeof str !== 'string') return { ok: false, error: 'Amount must be text.' };
  const s = str.trim();
  if (s === '') return { ok: false, error: 'Amount must not be empty.' };
  if (/[eE]/.test(s)) return { ok: false, error: 'Scientific notation is not supported.' };
  if (s.startsWith('+') || s.startsWith('-')) return { ok: false, error: 'Amount must not be negative.' };
  if (!AMOUNT_RE.test(s)) return { ok: false, error: 'Invalid amount format.' };
  const dot = s.indexOf('.');
  const frac = dot === -1 ? '' : s.slice(dot + 1);
  if (frac.length > maxDecimals) {
    return { ok: false, error: `Maximum ${maxDecimals} decimal places.` };
  }
  const normalized = dot === -1 ? s : s.replace(/0+$/, '').replace(/\.$/, '');
  if (!allowZero && (normalized === '0' || normalized === '')) {
    return { ok: false, error: 'Amount must be greater than 0.' };
  }
  return { ok: true, normalized: normalized === '' ? '0' : normalized };
}

/** Decimal string -> base units (BigInt). Assumes validateAmount passed. */
export function toBaseUnits(amountStr: string, decimals: number): bigint {
  const [whole, frac = ''] = amountStr.split('.');
  const padded = (frac + '0'.repeat(decimals)).slice(0, decimals);
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(padded || '0');
}

/** Base units (BigInt/number/string) -> display decimal string, trailing zeros trimmed. */
export function fromBaseUnits(units: bigint | number | string, decimals: number): string {
  const u = BigInt(units);
  const base = 10n ** BigInt(decimals);
  const whole = u / base;
  const frac = (u % base).toString().padStart(decimals, '0').replace(/0+$/, '');
  return frac === '' ? whole.toString() : `${whole}.${frac}`;
}

export function lamportsToSol(lamports: bigint | number | string): string {
  return fromBaseUnits(lamports, SOL_DECIMALS);
}

export function solToLamports(solStr: string): bigint {
  return toBaseUnits(solStr, SOL_DECIMALS);
}

export function formatSol(lamports: bigint | number | string): string {
  return `${lamportsToSol(lamports)} SOL`;
}

/** True when balance covers amount + fee (all in base units). */
export function isSufficientBalance(balanceUnits: bigint | number | string, amountUnits: bigint | number | string, feeUnits: bigint | number | string = 0n): boolean {
  return BigInt(balanceUnits) >= BigInt(amountUnits) + BigInt(feeUnits);
}

// ------------------------------------------------------- Solana Pay URL ---
// Hand-rolled query encoding (no URLSearchParams): encodeURIComponent-based,
// spaces as %20 (valid per the Solana Pay spec). Parsing accepts both %20 and '+'.
function encodeQuery(params: [string, string][]): string {
  return params.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
}

function parseQuery(query: string): Map<string, string> {
  const out = new Map<string, string>();
  if (!query) return out;
  for (const pair of query.split('&')) {
    if (!pair) continue;
    const eq = pair.indexOf('=');
    const rawK = eq === -1 ? pair : pair.slice(0, eq);
    const rawV = eq === -1 ? '' : pair.slice(eq + 1);
    const k = decodeURIComponent(rawK.replace(/\+/g, ' '));
    const v = decodeURIComponent(rawV.replace(/\+/g, ' '));
    if (!out.has(k)) out.set(k, v);
  }
  return out;
}

export interface SolanaPayUrlOptions {
  recipient: string;
  amount?: string;
  token?: string;
  label?: string;
  message?: string;
  memo?: string;
  reference?: string;
}

/**
 * Build a Solana Pay transfer-request URL (spec v1).
 * @param o amount: decimal string in user units (SOL or token uiAmount). Omit to
 * let the wallet ask the user. token: SPL mint address (omit for SOL).
 */
export function buildSolanaPayUrl(o: SolanaPayUrlOptions): string {
  if (!o || typeof o !== 'object') throw new Error('Invalid parameter.');
  const { recipient, amount, token, label, message, memo, reference } = o;
  if (!isValidAddress(recipient)) throw new Error('Invalid recipient address.');
  const maxDecimals = token ? USDC_DECIMALS : SOL_DECIMALS;
  const params: [string, string][] = [];
  if (amount !== undefined && amount !== null && String(amount).trim() !== '') {
    const v = validateAmount(String(amount), maxDecimals, { allowZero: true });
    if (!v.ok) throw new Error(`Invalid amount: ${v.error}`);
    params.push(['amount', v.normalized!]);
  }
  if (token !== undefined && token !== null && String(token).trim() !== '') {
    if (!isValidAddress(token)) throw new Error('Invalid token mint address.');
    params.push(['spl-token', token]);
  }
  if (reference) {
    if (!isValidAddress(reference)) throw new Error('Invalid reference.');
    params.push(['reference', reference]);
  }
  if (label) params.push(['label', label]);
  if (message) params.push(['message', message]);
  if (memo) params.push(['memo', memo]);
  const q = encodeQuery(params);
  return `solana:${recipient}${q ? `?${q}` : ''}`;
}

export interface ParsedSolanaPayUrl {
  recipient: string;
  amount: string | null;
  token: string | null;
  reference: string | null;
  label: string | null;
  message: string | null;
  memo: string | null;
}

/** Parse a Solana Pay transfer-request URL back into its fields. Throws on bad input. */
export function parseSolanaPayUrl(url: string): ParsedSolanaPayUrl {
  if (typeof url !== 'string' || !url.startsWith('solana:')) {
    throw new Error('URL must start with solana:.');
  }
  const rest = url.slice('solana:'.length);
  const [recipient, query = ''] = rest.split('?');
  if (!isValidAddress(recipient)) throw new Error('Invalid recipient address.');
  const p = parseQuery(query);
  const get = (k: string): string | null => (p.has(k) ? p.get(k)! : null);
  const out: ParsedSolanaPayUrl = {
    recipient,
    amount: get('amount'),
    token: get('spl-token'),
    reference: get('reference'),
    label: get('label'),
    message: get('message'),
    memo: get('memo'),
  };
  if (out.amount !== null) {
    const maxDecimals = out.token ? USDC_DECIMALS : SOL_DECIMALS;
    const v = validateAmount(out.amount, maxDecimals, { allowZero: true });
    if (!v.ok) throw new Error(`Invalid amount: ${v.error}`);
    out.amount = v.normalized!;
  }
  if (out.token !== null && !isValidAddress(out.token)) throw new Error('Invalid token mint address.');
  return out;
}

// ------------------------------------------------- Merchant Mode (IDR) ----
// Live prices come from the PUBLIC CoinGecko endpoint (no API key):
//   https://api.coingecko.com/api/v3/simple/price?ids=solana,usd-coin&vs_currencies=idr,usd
// No key exists anywhere in this repo.
export const COINGECKO_PRICE_URL =
  'https://api.coingecko.com/api/v3/simple/price?ids=solana,usd-coin&vs_currencies=idr,usd&include_24hr_change=true';
export const QUOTE_TTL_MS = 60_000; // a bill's rate is locked 60 seconds, then re-quoted

export interface ParseIdrResult {
  ok: boolean;
  error?: string;
  amount?: string;
}

/**
 * Parse a Rupiah amount from user input.
 * Accepts digits with Indonesian thousand separators "." (e.g. "200.000").
 * Returns { ok: true, amount: "200000" } (digits only) or { ok: false, error }.
 */
export function parseIdrAmount(str: unknown): ParseIdrResult {
  if (typeof str !== 'string') return { ok: false, error: 'Amount must be text.' };
  const s = str.trim().replace(/\s+/g, '');
  if (s === '') return { ok: false, error: 'Amount must not be empty.' };
  // digits only, or correct "." thousand separators (groups of 3): "200.000"
  if (!/^[0-9]+(\.[0-9]{3})*$/.test(s))
    return { ok: false, error: 'Rupiah amount must contain only digits ("." thousand separators allowed, e.g. 200.000).' };
  const digits = s.replace(/\./g, '');
  if (/^0+$/.test(digits)) return { ok: false, error: 'Amount must be greater than Rp0.' };
  if (digits.length > 15) return { ok: false, error: 'Amount is too large.' };
  return { ok: true, amount: digits.replace(/^0+/, '') || '0' };
}

/** Format digit-string Rupiah with "." thousand separators: "200000" -> "200.000". */
export function formatIdr(digits: string | number): string {
  const d = String(digits).replace(/\D/g, '').replace(/^0+/, '') || '0';
  return d.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Format a decimal rate Indonesian-style: "18376.11" -> "18.376,11"; "1044905" -> "1.044.905". */
export function formatIdrDecimal(str: string | number): string {
  const [whole, frac = ''] = String(str).split('.');
  const f = frac.replace(/0+$/, '');
  return f === '' ? formatIdr(whole) : `${formatIdr(whole)},${f}`;
}

/**
 * Convert Rupiah -> crypto (BigInt base units), ROUNDED DOWN to the token's
 * decimals. Rounding down means the buyer never pays more than the bill value.
 * @param idrStr Rupiah amount (digits only, from parseIdrAmount)
 * @param rateStr rate in Rupiah per 1 crypto, decimal (e.g. "18376.11")
 * @param decimals token decimals (9 SOL, 6 USDC)
 */
export function idrToCryptoUnits(idrStr: string, rateStr: string, decimals: number): bigint {
  if (typeof idrStr !== 'string' || !/^[0-9]+$/.test(idrStr) || BigInt(idrStr) <= 0n) {
    throw new Error('Invalid Rupiah amount.');
  }
  if (typeof rateStr !== 'string' || !/^[0-9]+(\.[0-9]+)?$/.test(rateStr)) {
    throw new Error('Invalid rate.');
  }
  const [rw, rf = ''] = rateStr.split('.');
  const rateInt = BigInt(rw + rf);
  if (rateInt <= 0n) throw new Error('The rate must be greater than 0.');
  // crypto = idr / rate ; in base units, rounded down:
  // floor(idr * 10^rateScale * 10^decimals / rateInt)
  return (BigInt(idrStr) * 10n ** BigInt(rf.length) * 10n ** BigInt(decimals)) / rateInt;
}

/** Convert Rupiah -> display-ready crypto amount string (e.g. "10.883696"). */
export function idrToCrypto(idrStr: string, rateStr: string, decimals: number): string {
  return fromBaseUnits(idrToCryptoUnits(idrStr, rateStr, decimals), decimals);
}

// ------------------------------------------------------------ quote lock ---
/** Expiry time (epoch ms) for a quote created right now. */
export function quoteExpiresAt(nowMs: number): number {
  return nowMs + QUOTE_TTL_MS;
}

/** Remaining quote time in ms (never negative). */
export function quoteRemainingMs(expiresAt: number, nowMs: number): number {
  return Math.max(0, expiresAt - nowMs);
}

/** True when the quote has expired at time nowMs. */
export function isQuoteExpired(expiresAt: number, nowMs: number): boolean {
  return nowMs >= expiresAt;
}

/** Format remaining time for the countdown: 58400 -> "59s" (rounds up). */
export function formatCountdown(ms: number): string {
  return `${Math.ceil(Math.max(0, ms) / 1000)}s`;
}

// ------------------------------------------------------- bill link (pay) ---
export interface ParsedBill {
  recipient: string;
  amount: string;
  token: 'SOL' | 'USDC';
  tokenMint: string | null;
  label: string | null;
  message: string | null;
}

/**
 * Parse a Solana Pay bill link into ready-to-use payment data.
 * Rejects: not a solana: URL, no amount, amount 0, or a token other than SOL/USDC
 * on the active network (testnet: USDC is not supported — Circle does not issue
 * USDC on Solana Testnet).
 */
export function parseBillLink(url: string, networkId: NetworkId = DEFAULT_NETWORK_ID): ParsedBill {
  const net = getNetwork(networkId);
  const p = parseSolanaPayUrl(url);
  if (p.amount === null) throw new Error('The bill link does not include an amount.');
  if (p.amount === '0') throw new Error('The bill amount must be greater than 0.');
  if (p.token !== null) {
    if (!net.usdcSupported || p.token !== net.usdcMint) {
      throw new Error(
        `Token in the link is not supported — this app only supports SOL${net.usdcSupported ? ' and USDC' : ''} on ${net.label}.`,
      );
    }
  }
  return {
    recipient: p.recipient,
    amount: p.amount,
    token: p.token === null ? 'SOL' : 'USDC',
    tokenMint: p.token,
    label: p.label,
    message: p.message,
  };
}

// ------------------------------------------------------------- receipt -----
export const RECEIPT_STATUSES = ['settled', 'pending', 'failed'] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

export interface Receipt {
  signature: string;
  amount: string;
  token: 'SOL' | 'USDC';
  recipient: string;
  note: string;
  status: ReceiptStatus;
  time: number; // unix seconds
  network: NetworkId;
}

export interface SignatureStatusInfo {
  err?: unknown;
  confirmationStatus?: string;
  confirmations?: number | null;
}

/**
 * Map one getSignatureStatuses entry to a receipt status.
 * null when the signature is not found on the network yet.
 * confirmed/finalized -> settled; err -> failed; anything else -> pending.
 */
export function receiptStatusFromSignatureStatus(info: SignatureStatusInfo | null | undefined): ReceiptStatus {
  if (info === null || info === undefined) return 'pending';
  if (info.err) return 'failed';
  if (info.confirmationStatus === 'confirmed' || info.confirmationStatus === 'finalized') return 'settled';
  return 'pending';
}

/**
 * Build a payment receipt object (stored on-device, shown in History).
 * network: the id of the network the transaction was sent on ('devnet' when
 * omitted — receipts from before the network filter are treated as devnet).
 * Receipts only show on the network where they were created, so a devnet
 * receipt is never mistaken for a mainnet one.
 */
export function buildReceipt(o: {
  signature: string;
  amount: string;
  token: 'SOL' | 'USDC';
  recipient: string;
  note?: string;
  status: ReceiptStatus;
  time: number;
  network?: NetworkId;
}): Receipt {
  if (!o || typeof o !== 'object') throw new Error('Invalid receipt data.');
  const { signature, amount, token, recipient, note = '', status, time, network = DEFAULT_NETWORK_ID } = o;
  if (typeof signature !== 'string' || signature.trim() === '') throw new Error('Invalid receipt signature.');
  if (typeof amount !== 'string' || amount.trim() === '') throw new Error('Invalid receipt amount.');
  if (token !== 'SOL' && token !== 'USDC') throw new Error('Invalid receipt token.');
  if (!isValidAddress(recipient)) throw new Error('Invalid receipt recipient address.');
  if (!RECEIPT_STATUSES.includes(status)) throw new Error('Invalid receipt status.');
  if (typeof time !== 'number' || !Number.isFinite(time) || time <= 0) throw new Error('Invalid receipt time.');
  if (!isValidNetworkId(network)) throw new Error('Invalid receipt network.');
  return { signature: signature.trim(), amount: amount.trim(), token, recipient, note: String(note), status, time, network };
}

// ---------------------------------------------------------------- display --
export function shortAddress(addr: string, head = 4, tail = 4): string {
  if (typeof addr !== 'string' || addr.length <= head + tail + 1) return addr;
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}

export function explorerTxUrl(signature: string, networkId: NetworkId = DEFAULT_NETWORK_ID): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=${getNetwork(networkId).explorerCluster}`;
}

export function explorerAddressUrl(address: string, networkId: NetworkId = DEFAULT_NETWORK_ID): string {
  return `https://explorer.solana.com/address/${address}?cluster=${getNetwork(networkId).explorerCluster}`;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Format a unix timestamp as e.g. "6 Dec, 14:32" (manual, no Intl dependency). */
export function formatTime(unixSeconds: number | null | undefined): string {
  if (!unixSeconds) return '—';
  const d = new Date(unixSeconds * 1000);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}, ${hh}:${mm}`;
}

// ------------------------------------------------------------- history ----
export interface TxSummary {
  signature: string;
  time: number | null;
  status: 'success' | 'failed';
  solDeltaLamports: bigint | null;
  tokenDelta: { mint: string; uiAmountString: string; direction: 'send' | 'receive' } | null;
  kind: 'send' | 'receive' | 'other';
}

interface ParsedTx {
  transaction?: {
    signatures?: string[];
    message?: {
      accountKeys?: Array<string | { pubkey: string }>;
    };
  };
  meta?: {
    err?: unknown;
    preBalances?: number[];
    postBalances?: number[];
    preTokenBalances?: Array<{ mint: string; owner: string; uiTokenAmount: { uiAmountString: string } }>;
    postTokenBalances?: Array<{ mint: string; owner: string; uiTokenAmount: { uiAmountString: string } }>;
  };
  blockTime?: number | null;
}

/**
 * Summarize one parsed transaction (getTransaction, jsonParsed) for a wallet.
 * SOL delta comes from pre/post balances; token delta from pre/post token
 * balances for the USDC mint. Pure function — easy to test with a fixture.
 */
export function extractTxSummary(tx: ParsedTx, walletAddress: string, usdcMint: string = USDC_MINT): TxSummary {
  if (!tx || !tx.transaction) throw new Error('Invalid transaction.');
  const meta = tx.meta || {};
  const msg = tx.transaction.message || {};
  const keys = msg.accountKeys || [];
  const idx = keys.findIndex((k) => (typeof k === 'string' ? k : k.pubkey) === walletAddress);
  const status = meta.err ? 'failed' : 'success';
  let solDelta: bigint | null = null;
  if (idx >= 0 && Array.isArray(meta.preBalances) && Array.isArray(meta.postBalances)) {
    solDelta = BigInt(meta.postBalances[idx]) - BigInt(meta.preBalances[idx]);
  }
  let tokenDelta: TxSummary['tokenDelta'] = null;
  const pre = (meta.preTokenBalances || []).filter((b) => b.mint === usdcMint && b.owner === walletAddress);
  const post = (meta.postTokenBalances || []).filter((b) => b.mint === usdcMint && b.owner === walletAddress);
  const preAmt = pre.length ? pre[0].uiTokenAmount : null;
  const postAmt = post.length ? post[0].uiTokenAmount : null;
  if (preAmt && postAmt && preAmt.uiAmountString !== postAmt.uiAmountString) {
    const d = Number(postAmt.uiAmountString) - Number(preAmt.uiAmountString);
    tokenDelta = { mint: usdcMint, uiAmountString: String(Math.abs(d)), direction: d < 0 ? 'send' : 'receive' };
  } else if (postAmt && !preAmt) {
    tokenDelta = { mint: usdcMint, uiAmountString: postAmt.uiAmountString, direction: 'receive' };
  } else if (preAmt && !postAmt) {
    tokenDelta = { mint: usdcMint, uiAmountString: preAmt.uiAmountString, direction: 'send' };
  }
  let kind: TxSummary['kind'] = 'other';
  if (tokenDelta) kind = tokenDelta.direction;
  else if (solDelta !== null && solDelta !== 0n) kind = solDelta < 0n ? 'send' : 'receive';
  return {
    signature: tx.transaction.signatures ? tx.transaction.signatures[0] : '',
    time: tx.blockTime || null,
    status,
    solDeltaLamports: solDelta,
    tokenDelta,
    kind,
  };
}
