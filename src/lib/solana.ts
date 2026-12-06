// Konekta Mobile — Solana RPC (raw JSON-RPC over fetch, with retries) and
// transaction building (web3.js VersionedTransaction for MWA signing).
// Same behavior as the Konekta web app (~/workspace/konekta/app.js): the public
// RPC rate-limits (HTTP 429), so every call retries up to 3 times.

import {
  Connection,
  PublicKey,
  SystemProgram,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';
import {
  createAssociatedTokenAccountInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddress,
} from '@solana/spl-token';
import { NETWORKS, USDC_DECIMALS, SOL_DECIMALS, type NetworkId } from './pay';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Raw JSON-RPC call with retries on 429/502/503/504. Returns data.result. */
export async function rpc(
  rpcUrl: string,
  method: string,
  params: unknown[] = [],
  fetchFn: typeof fetch = fetch,
): Promise<unknown> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetchFn(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      });
      if (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) {
        lastError = new Error(`RPC busy (HTTP ${res.status}) — retrying.`);
        await sleep(attempt === 0 ? 600 : 1500);
        continue;
      }
      if (!res.ok) throw new Error(`RPC failed (HTTP ${res.status}).`);
      const data = (await res.json()) as { error?: { message?: string }; result?: unknown };
      if (data.error) throw new Error(`RPC: ${data.error.message || 'error'}`);
      return data.result;
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
      if (attempt < 2) await sleep(attempt === 0 ? 600 : 1500);
    }
  }
  throw lastError ?? new Error('RPC call failed.');
}

export interface BalanceResult {
  solLamports: bigint;
  usdcRaw: { amount: string; uiAmountString: string } | null;
  usdcDecimals: number;
  usdcKnown: boolean;
}

/** Load SOL + USDC balances for an address on a network. USDC is skipped on testnet. */
export async function loadBalances(
  networkId: NetworkId,
  address: string,
  fetchFn: typeof fetch = fetch,
): Promise<BalanceResult> {
  const net = NETWORKS[networkId];
  const [bal, tokenAccounts, supply] = await Promise.all([
    rpc(net.rpc, 'getBalance', [address], fetchFn) as Promise<{ value: number }>,
    net.usdcSupported
      ? (rpc(net.rpc, 'getTokenAccountsByOwner', [address, { mint: net.usdcMint }, { encoding: 'jsonParsed' }], fetchFn) as Promise<{
          value: Array<{ account: { data: { parsed: { info: { tokenAmount: { amount: string; uiAmountString: string } } } } } }>;
        }>)
      : Promise.resolve({ value: [] }),
    net.usdcSupported
      ? (rpc(net.rpc, 'getTokenSupply', [net.usdcMint], fetchFn).catch(() => null) as Promise<{ value: { decimals: number } } | null>)
      : Promise.resolve(null),
  ]);
  const out: BalanceResult = {
    solLamports: BigInt(bal.value),
    usdcRaw: null,
    usdcDecimals: USDC_DECIMALS,
    usdcKnown: false,
  };
  if (net.usdcSupported) {
    if (supply && supply.value && typeof supply.value.decimals === 'number') {
      out.usdcDecimals = supply.value.decimals;
      out.usdcKnown = true;
    }
    let total = 0n;
    let ui = '0';
    for (const a of tokenAccounts.value || []) {
      const amt = a.account.data.parsed.info.tokenAmount;
      total += BigInt(amt.amount);
      ui = amt.uiAmountString;
    }
    out.usdcRaw = { amount: total.toString(), uiAmountString: ui };
  }
  return out;
}

/** getSignaturesForAddress (limit 10) — raw signature rows. */
export async function getSignatures(
  networkId: NetworkId,
  address: string,
  fetchFn: typeof fetch = fetch,
): Promise<Array<{ signature: string; blockTime: number | null; err: unknown }>> {
  const net = NETWORKS[networkId];
  let sigs = (await rpc(net.rpc, 'getSignaturesForAddress', [address, { limit: 10 }], fetchFn)) as Array<{
    signature: string;
    blockTime: number | null;
    err: unknown;
  }>;
  if (!sigs.length) {
    // An empty result can be a lagging RPC node — check once more.
    await sleep(1500);
    sigs = (await rpc(net.rpc, 'getSignaturesForAddress', [address, { limit: 10 }], fetchFn)) as typeof sigs;
  }
  return sigs;
}

/** getTransaction (jsonParsed) for one signature, or null. */
export async function getParsedTransaction(
  networkId: NetworkId,
  signature: string,
  fetchFn: typeof fetch = fetch,
): Promise<unknown | null> {
  const net = NETWORKS[networkId];
  try {
    return await rpc(
      net.rpc,
      'getTransaction',
      [signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }],
      fetchFn,
    );
  } catch {
    return null;
  }
}

/** getSignatureStatuses for one signature; returns the first entry (or null). */
export async function getSignatureStatus(
  networkId: NetworkId,
  signature: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ err?: unknown; confirmationStatus?: string } | null> {
  const net = NETWORKS[networkId];
  const res = (await rpc(net.rpc, 'getSignatureStatuses', [[signature]], fetchFn)) as {
    value: Array<{ err?: unknown; confirmationStatus?: string } | null>;
  };
  const info = res && res.value ? res.value[0] : null;
  return info === undefined ? null : info;
}

// ------------------------------------------------------- send (MWA) ------
export interface SendDraft {
  token: 'SOL' | 'USDC';
  to: string;
  amountStr: string; // normalized decimal string
  amountUnits: bigint;
  decimals: number;
  note?: string;
  mainnetConfirmed?: boolean;
}

export interface BuiltTransaction {
  transaction: VersionedTransaction;
  latestBlockhash: { blockhash: string; lastValidBlockHeight: number };
  minContextSlot: number;
}

/**
 * Build a VersionedTransaction for a send (SOL transfer, or USDC
 * TransferChecked + create the recipient's associated token account first when
 * it does not exist yet — the ~0.002 SOL account-creation fee is paid by the
 * sender, exactly like the web app). The transaction is NOT signed here: the
 * caller sends it through Mobile Wallet Adapter (signAndSendTransactions).
 */
export async function buildSendTransaction(
  networkId: NetworkId,
  fromAddress: string,
  draft: SendDraft,
  connection: Connection,
): Promise<BuiltTransaction> {
  const net = NETWORKS[networkId];
  const fromPubkey = new PublicKey(fromAddress);
  const toPubkey = new PublicKey(draft.to);
  const {
    context: { slot: minContextSlot },
    value: latestBlockhash,
  } = await connection.getLatestBlockhashAndContext();

  const instructions = [];
  if (draft.token === 'SOL') {
    instructions.push(
      SystemProgram.transfer({
        fromPubkey,
        toPubkey,
        lamports: Number(draft.amountUnits),
      }),
    );
  } else {
    if (!net.usdcMint) throw new Error('USDC is not supported on this network.');
    const mint = new PublicKey(net.usdcMint);
    const senderAta = await getAssociatedTokenAddress(mint, fromPubkey);
    const recipientAta = await getAssociatedTokenAddress(mint, toPubkey);
    const recipientAtaInfo = await connection.getAccountInfo(recipientAta);
    if (!recipientAtaInfo) {
      instructions.push(
        createAssociatedTokenAccountInstruction(fromPubkey, recipientAta, toPubkey, mint),
      );
    }
    instructions.push(
      createTransferCheckedInstruction(senderAta, mint, recipientAta, fromPubkey, draft.amountUnits, draft.decimals),
    );
  }

  const message = new TransactionMessage({
    payerKey: fromPubkey,
    recentBlockhash: latestBlockhash.blockhash,
    instructions,
  }).compileToLegacyMessage();
  const transaction = new VersionedTransaction(message);
  return { transaction, latestBlockhash, minContextSlot };
}

/** Poll getSignatureStatuses until settled/failed or the timeout elapses. */
export async function pollConfirmation(
  networkId: NetworkId,
  signature: string,
  timeoutMs = 30_000,
  fetchFn: typeof fetch = fetch,
): Promise<'settled' | 'pending' | 'failed'> {
  const { receiptStatusFromSignatureStatus } = await import('./pay');
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const info = await getSignatureStatus(networkId, signature, fetchFn);
      const status = receiptStatusFromSignatureStatus(info === undefined ? null : info);
      if (status !== 'pending') return status;
    } catch {
      // Transient RPC failure — keep trying until the timeout.
    }
    await sleep(3000);
  }
  return 'pending';
}

export { SOL_DECIMALS };
