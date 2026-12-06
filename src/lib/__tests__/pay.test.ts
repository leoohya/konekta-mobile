// Unit tests for src/lib/pay.ts — ported from the Konekta web app's
// test/pay.test.js (118 tests, all passing there). Run with:
//   npx tsx --test src/lib/__tests__/pay.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  NETWORKS,
  NETWORK_IDS,
  DEFAULT_NETWORK_ID,
  getNetwork,
  isValidNetworkId,
  base58Decode,
  base58Encode,
  isValidAddress,
  validateAmount,
  toBaseUnits,
  fromBaseUnits,
  lamportsToSol,
  solToLamports,
  isSufficientBalance,
  buildSolanaPayUrl,
  parseSolanaPayUrl,
  parseIdrAmount,
  formatIdr,
  formatIdrDecimal,
  idrToCrypto,
  idrToCryptoUnits,
  quoteExpiresAt,
  quoteRemainingMs,
  isQuoteExpired,
  formatCountdown,
  parseBillLink,
  buildReceipt,
  receiptStatusFromSignatureStatus,
  shortAddress,
  explorerTxUrl,
  explorerAddressUrl,
  formatTime,
  extractTxSummary,
  USDC_MINT,
  MAINNET_USDC_MINT,
  QUOTE_TTL_MS,
} from '../pay';

const DEMO_ADDR = 'AVm1wwtnLtsdJSpgz8S2SfC4JDepipEwBpLYuHgQ25Yb';
const RECIPIENT = 'dv3qDFk1DTF36Z62bNvrCXe9sKATA6xvVy6A798xxAS';

describe('networks', () => {
  it('has exactly devnet/testnet/mainnet, default devnet', () => {
    assert.deepEqual([...NETWORK_IDS].sort(), ['devnet', 'mainnet', 'testnet']);
    assert.equal(DEFAULT_NETWORK_ID, 'devnet');
  });
  it('has the right RPC per network', () => {
    assert.equal(NETWORKS.devnet.rpc, 'https://api.devnet.solana.com');
    assert.equal(NETWORKS.testnet.rpc, 'https://api.testnet.solana.com');
    assert.equal(NETWORKS.mainnet.rpc, 'https://api.mainnet-beta.solana.com');
  });
  it('has the verified USDC mints (devnet + mainnet), none on testnet', () => {
    assert.equal(NETWORKS.devnet.usdcMint, '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU');
    assert.equal(NETWORKS.mainnet.usdcMint, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
    assert.equal(NETWORKS.testnet.usdcMint, null);
    assert.equal(NETWORKS.testnet.usdcSupported, false);
    assert.equal(NETWORKS.devnet.usdcSupported, true);
    assert.equal(NETWORKS.mainnet.usdcSupported, true);
    assert.equal(NETWORKS.mainnet.isMainnet, true);
    assert.equal(NETWORKS.devnet.isMainnet, false);
    assert.equal(USDC_MINT, NETWORKS.devnet.usdcMint);
    assert.equal(MAINNET_USDC_MINT, NETWORKS.mainnet.usdcMint);
  });
  it('getNetwork falls back to devnet for unknown ids — never mainnet', () => {
    assert.equal(getNetwork('bogus').id, 'devnet');
    assert.equal(getNetwork(undefined).id, 'devnet');
    assert.equal(getNetwork('mainnet').id, 'mainnet');
    assert.equal(isValidNetworkId('devnet'), true);
    assert.equal(isValidNetworkId('nope'), false);
  });
});

describe('base58', () => {
  it('round-trips encode/decode, including leading zero bytes', () => {
    const bytes = new Uint8Array([0, 0, 1, 2, 3, 255, 0, 17]);
    assert.deepEqual(base58Decode(base58Encode(bytes)), bytes);
    assert.equal(base58Encode(new Uint8Array([0, 0, 0])), '111');
  });
  it('rejects characters outside the alphabet', () => {
    assert.throws(() => base58Decode('0OIl'), /invalid base58 character/);
    assert.throws(() => base58Decode(''), /empty/);
  });
  it('validates Solana addresses (32 bytes)', () => {
    assert.equal(isValidAddress(DEMO_ADDR), true);
    assert.equal(isValidAddress(RECIPIENT), true);
    assert.equal(isValidAddress('not an address'), false);
    assert.equal(isValidAddress(''), false);
    // 43 chars that decode to 32 bytes are valid per the Solana Pay spec
    assert.equal(isValidAddress('11111111111111111111111111111111'), true);
  });
});

describe('amounts', () => {
  it('validates amounts per the Solana Pay spec', () => {
    assert.deepEqual(validateAmount('1.5', 9), { ok: true, normalized: '1.5' });
    assert.deepEqual(validateAmount('0.10', 9), { ok: true, normalized: '0.1' });
    assert.deepEqual(validateAmount('0', 9), { ok: false, error: 'Amount must be greater than 0.' });
    assert.deepEqual(validateAmount('0', 9, { allowZero: true }), { ok: true, normalized: '0' });
    assert.equal(validateAmount('1e3', 9).ok, false);
    assert.equal(validateAmount('-1', 9).ok, false);
    assert.equal(validateAmount('1.1234567890', 9).ok, false);
    assert.equal(validateAmount('1.123456', 6).ok, true);
    assert.equal(validateAmount('1.1234567', 6).ok, false);
    assert.equal(validateAmount('', 9).ok, false);
    assert.equal(validateAmount('abc', 9).ok, false);
  });
  it('converts SOL <-> lamports with BigInt', () => {
    assert.equal(solToLamports('1.5'), 1500000000n);
    assert.equal(lamportsToSol(1500000000n), '1.5');
    assert.equal(lamportsToSol(1n), '0.000000001');
    assert.equal(toBaseUnits('10.883696', 6), 10883696n);
    assert.equal(fromBaseUnits(10883696n, 6), '10.883696');
    assert.equal(fromBaseUnits(0n, 9), '0');
  });
  it('checks sufficient balance including the fee buffer', () => {
    assert.equal(isSufficientBalance(100n, 90n, 10n), true);
    assert.equal(isSufficientBalance(100n, 91n, 10n), false);
    assert.equal(isSufficientBalance(100n, 100n), true);
  });
});

describe('Solana Pay URLs', () => {
  it('builds and parses a SOL URL round-trip', () => {
    const url = buildSolanaPayUrl({ recipient: RECIPIENT, amount: '0.25', label: 'Konekta', message: 'Coffee payment' });
    assert.equal(url, 'solana:dv3qDFk1DTF36Z62bNvrCXe9sKATA6xvVy6A798xxAS?amount=0.25&label=Konekta&message=Coffee%20payment');
    const p = parseSolanaPayUrl(url);
    assert.equal(p.recipient, RECIPIENT);
    assert.equal(p.amount, '0.25');
    assert.equal(p.label, 'Konekta');
    assert.equal(p.message, 'Coffee payment');
    assert.equal(p.token, null);
  });
  it('builds and parses a USDC URL round-trip', () => {
    const url = buildSolanaPayUrl({ recipient: RECIPIENT, amount: '10.5', token: USDC_MINT, label: 'Konekta' });
    const p = parseSolanaPayUrl(url);
    assert.equal(p.token, USDC_MINT);
    assert.equal(p.amount, '10.5');
  });
  it('omits the amount when not given', () => {
    const url = buildSolanaPayUrl({ recipient: RECIPIENT });
    assert.equal(url, `solana:${RECIPIENT}`);
    assert.equal(parseSolanaPayUrl(url).amount, null);
  });
  it('rejects bad input', () => {
    assert.throws(() => buildSolanaPayUrl({ recipient: 'nope' }), /Invalid recipient address/);
    assert.throws(() => parseSolanaPayUrl('https://example.com'), /must start with solana:/);
    assert.throws(() => parseSolanaPayUrl(`solana:${RECIPIENT}?amount=1.1234567&spl-token=${USDC_MINT}`), /Invalid amount/);
    assert.throws(() => buildSolanaPayUrl({ recipient: RECIPIENT, amount: '1', token: 'bad' }), /Invalid token mint address/);
  });
});

describe('Rupiah (Merchant Mode)', () => {
  it('parses Rupiah with "." thousand separators', () => {
    assert.deepEqual(parseIdrAmount('200.000'), { ok: true, amount: '200000' });
    assert.deepEqual(parseIdrAmount('200000'), { ok: true, amount: '200000' });
    assert.deepEqual(parseIdrAmount('1.000.000'), { ok: true, amount: '1000000' });
    assert.equal(parseIdrAmount('200.00').ok, false);
    assert.equal(parseIdrAmount('200..000').ok, false);
    assert.equal(parseIdrAmount('Rp200.000').ok, false);
    assert.equal(parseIdrAmount('0').ok, false);
    assert.equal(parseIdrAmount('').ok, false);
  });
  it('formats Rupiah with "." separators', () => {
    assert.equal(formatIdr('200000'), '200.000');
    assert.equal(formatIdr('1000000'), '1.000.000');
    assert.equal(formatIdr('0'), '0');
    assert.equal(formatIdrDecimal('18376.11'), '18.376,11');
    assert.equal(formatIdrDecimal('1044905'), '1.044.905');
  });
  it('converts Rupiah -> crypto rounded DOWN (buyer never overpays)', () => {
    // Web-app verified values: Rp200.000 @ Rp18.376,11 -> 10.883696 USDC
    assert.equal(idrToCrypto('200000', '18376.11', 6), '10.883696');
    // Rp1.000.000 @ Rp1.044.905 -> 0.957024801 SOL
    assert.equal(idrToCrypto('1000000', '1044905', 9), '0.957024801');
    assert.equal(idrToCryptoUnits('200000', '18376.11', 6), 10883696n);
    assert.throws(() => idrToCrypto('0', '18376.11', 6), /Invalid Rupiah amount/);
    assert.throws(() => idrToCrypto('200000', '0', 6), /greater than 0/);
  });
});

describe('quote lock', () => {
  it('expires after 60s and counts down rounded up', () => {
    assert.equal(QUOTE_TTL_MS, 60000);
    assert.equal(quoteExpiresAt(1000), 61000);
    assert.equal(quoteRemainingMs(61000, 3000), 58000);
    assert.equal(quoteRemainingMs(61000, 99999), 0);
    assert.equal(isQuoteExpired(61000, 60999), false);
    assert.equal(isQuoteExpired(61000, 61000), true);
    assert.equal(formatCountdown(58400), '59s');
    assert.equal(formatCountdown(1000), '1s');
    assert.equal(formatCountdown(0), '0s');
  });
});

describe('bill links', () => {
  it('parses a SOL bill on every network', () => {
    for (const net of ['devnet', 'testnet', 'mainnet'] as const) {
      const b = parseBillLink(`solana:${RECIPIENT}?amount=0.25&label=Konekta&message=Coffee`, net);
      assert.equal(b.token, 'SOL');
      assert.equal(b.amount, '0.25');
      assert.equal(b.recipient, RECIPIENT);
    }
  });
  it('parses a USDC bill on devnet and mainnet, rejects it on testnet', () => {
    const dev = parseBillLink(`solana:${RECIPIENT}?amount=10&spl-token=${USDC_MINT}`, 'devnet');
    assert.equal(dev.token, 'USDC');
    const main = parseBillLink(`solana:${RECIPIENT}?amount=10&spl-token=${MAINNET_USDC_MINT}`, 'mainnet');
    assert.equal(main.token, 'USDC');
    assert.throws(
      () => parseBillLink(`solana:${RECIPIENT}?amount=10&spl-token=${USDC_MINT}`, 'testnet'),
      /not supported/,
    );
    assert.throws(
      () => parseBillLink(`solana:${RECIPIENT}?amount=10&spl-token=${MAINNET_USDC_MINT}`, 'devnet'),
      /not supported/,
    );
  });
  it('rejects bill links without an amount or with amount 0', () => {
    assert.throws(() => parseBillLink(`solana:${RECIPIENT}?label=X`), /does not include an amount/);
    assert.throws(() => parseBillLink(`solana:${RECIPIENT}?amount=0`), /greater than 0/);
    assert.throws(() => parseBillLink('https://example.com'), /must start with solana:/);
  });
});

describe('receipts', () => {
  const base = {
    signature: '5'.repeat(88).slice(0, 88),
    amount: '0.01',
    token: 'SOL' as const,
    recipient: RECIPIENT,
    status: 'settled' as const,
    time: 1796520000,
  };
  it('builds a receipt, defaulting the network to devnet', () => {
    const r = buildReceipt(base);
    assert.equal(r.network, 'devnet');
    assert.equal(r.note, '');
  });
  it('rejects invalid receipt data', () => {
    assert.throws(() => buildReceipt({ ...base, signature: '' }), /Invalid receipt signature/);
    assert.throws(() => buildReceipt({ ...base, token: 'BTC' as never }), /Invalid receipt token/);
    assert.throws(() => buildReceipt({ ...base, status: 'done' as never }), /Invalid receipt status/);
    assert.throws(() => buildReceipt({ ...base, network: 'bogus' as never }), /Invalid receipt network/);
    assert.throws(() => buildReceipt({ ...base, recipient: 'nope' }), /Invalid receipt recipient/);
  });
  it('maps signature statuses to receipt statuses', () => {
    assert.equal(receiptStatusFromSignatureStatus(null), 'pending');
    assert.equal(receiptStatusFromSignatureStatus(undefined), 'pending');
    assert.equal(receiptStatusFromSignatureStatus({ confirmationStatus: 'processed' }), 'pending');
    assert.equal(receiptStatusFromSignatureStatus({ confirmationStatus: 'confirmed' }), 'settled');
    assert.equal(receiptStatusFromSignatureStatus({ confirmationStatus: 'finalized' }), 'settled');
    assert.equal(receiptStatusFromSignatureStatus({ err: { InstructionError: [0, 'x'] } }), 'failed');
  });
});

describe('display helpers', () => {
  it('shortens addresses and builds Explorer URLs per network', () => {
    assert.equal(shortAddress(DEMO_ADDR, 6, 6), 'AVm1ww…gQ25Yb');
    assert.equal(explorerTxUrl('sig123', 'devnet'), 'https://explorer.solana.com/tx/sig123?cluster=devnet');
    assert.equal(explorerTxUrl('sig123', 'mainnet'), 'https://explorer.solana.com/tx/sig123?cluster=mainnet-beta');
    assert.equal(explorerAddressUrl(DEMO_ADDR, 'testnet'), `https://explorer.solana.com/address/${DEMO_ADDR}?cluster=testnet`);
  });
  it('formats times as "6 Dec, 14:32"', () => {
    assert.equal(formatTime(null), '—');
    assert.equal(formatTime(0), '—');
    const s = formatTime(1796520000);
    assert.match(s, /^\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec), \d{2}:\d{2}$/);
  });
});

describe('extractTxSummary', () => {
  it('summarizes a SOL send from pre/post balances', () => {
    const tx = {
      transaction: { signatures: ['sig1'], message: { accountKeys: [DEMO_ADDR, RECIPIENT] } },
      meta: { err: null, preBalances: [1000000000, 0], postBalances: [989999995, 10000000] },
      blockTime: 1796520000,
    };
    const s = extractTxSummary(tx, DEMO_ADDR);
    assert.equal(s.kind, 'send');
    assert.equal(s.status, 'success');
    assert.equal(s.solDeltaLamports, -10000005n);
    assert.equal(s.tokenDelta, null);
  });
  it('summarizes a USDC receive from token balances', () => {
    const tx = {
      transaction: { signatures: ['sig2'], message: { accountKeys: [DEMO_ADDR] } },
      meta: {
        err: null,
        preBalances: [1000000000],
        postBalances: [999995000],
        preTokenBalances: [],
        postTokenBalances: [
          { mint: USDC_MINT, owner: DEMO_ADDR, uiTokenAmount: { uiAmountString: '10.5' } },
        ],
      },
      blockTime: 1796520000,
    };
    const s = extractTxSummary(tx, DEMO_ADDR);
    assert.equal(s.kind, 'receive');
    assert.equal(s.tokenDelta?.uiAmountString, '10.5');
    assert.equal(s.tokenDelta?.direction, 'receive');
  });
  it('marks a failed transaction', () => {
    const tx = {
      transaction: { signatures: ['sig3'], message: { accountKeys: [DEMO_ADDR] } },
      meta: { err: { InstructionError: [0, 'x'] }, preBalances: [1000], postBalances: [1000] },
      blockTime: 1796520000,
    };
    assert.equal(extractTxSummary(tx, DEMO_ADDR).status, 'failed');
    assert.throws(() => extractTxSummary({}, DEMO_ADDR), /Invalid transaction/);
  });
});
