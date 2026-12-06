// Konekta Mobile — on-device persistence (AsyncStorage).
// Only two things are stored: the network choice and payment receipts.
// No private key, seed phrase, or API key is ever stored anywhere.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildReceipt, DEFAULT_NETWORK_ID, isValidNetworkId, type NetworkId, type Receipt } from './pay';

export const RECEIPTS_KEY = 'konekta:receipts:v1';
export const NETWORK_KEY = 'konekta:network:v1';
const MAX_RECEIPTS = 20;

// Receipts stored before the English UI used Indonesian statuses
// ('lunas'/'menunggu'/'gagal'); map them so old receipts still render.
const LEGACY_RECEIPT_STATUS: Record<string, Receipt['status']> = {
  lunas: 'settled',
  menunggu: 'pending',
  gagal: 'failed',
};

/** Load the stored network choice; anything unknown -> devnet (never mainnet). */
export async function loadStoredNetwork(): Promise<NetworkId> {
  try {
    const v = await AsyncStorage.getItem(NETWORK_KEY);
    return isValidNetworkId(v) ? v : DEFAULT_NETWORK_ID;
  } catch {
    return DEFAULT_NETWORK_ID;
  }
}

export async function saveStoredNetwork(id: NetworkId): Promise<void> {
  try {
    await AsyncStorage.setItem(NETWORK_KEY, id);
  } catch {
    // Storage denied — the choice just doesn't persist this session.
  }
}

/** Load stored receipts (newest first, max 20), migrating legacy statuses. */
export async function loadStoredReceipts(): Promise<Receipt[]> {
  try {
    const raw = await AsyncStorage.getItem(RECEIPTS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    let migrated = false;
    const out: Receipt[] = arr
      .filter((r) => r && typeof r.signature === 'string')
      .map((r) => {
        if (LEGACY_RECEIPT_STATUS[r.status]) {
          migrated = true;
          return { ...r, status: LEGACY_RECEIPT_STATUS[r.status] };
        }
        return r;
      })
      .map((r) => {
        try {
          return buildReceipt(r);
        } catch {
          return null;
        }
      })
      .filter((r): r is Receipt => r !== null)
      .slice(0, MAX_RECEIPTS);
    if (migrated) await saveStoredReceipts(out);
    return out;
  } catch {
    return [];
  }
}

export async function saveStoredReceipts(receipts: Receipt[]): Promise<void> {
  try {
    await AsyncStorage.setItem(RECEIPTS_KEY, JSON.stringify(receipts.slice(0, MAX_RECEIPTS)));
  } catch {
    // Storage full/denied — receipts still show on screen this session.
  }
}

/** Prepend a receipt (deduped by signature), keep max 20. */
export function addReceipt(receipts: Receipt[], receipt: Receipt): Receipt[] {
  return [receipt, ...receipts.filter((r) => r.signature !== receipt.signature)].slice(0, MAX_RECEIPTS);
}
