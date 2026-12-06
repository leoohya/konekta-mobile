// Konekta Mobile — History tab: digital receipts (on-device, max 20, this
// network only) + on-chain transaction history from the RPC.
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useKonekta } from '@/src/state/konekta'
import { explorerTxUrl, formatTime, fromBaseUnits, shortAddress } from '@/src/lib/pay'
import { C, FONT, KBtn, KCard, KError, KHint, KTitle, Pill } from '@/components/konekta/ui'

export default function HistoryScreen() {
  const { network, address, receipts, recheckReceipt, history, historyLoading, historyError, loadHistory } =
    useKonekta()

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <KCard>
        <KTitle>Payment Receipts</KTitle>
        {!address ? (
          <KHint>Connect your wallet or view an address to see receipts.</KHint>
        ) : receipts.length === 0 ? (
          <KHint>
            No receipts yet on {network.label} — receipts from sends made in this app are saved
            on-device (max 20, newest first).
          </KHint>
        ) : (
          receipts.map((r) => (
            <View key={r.signature} style={styles.row}>
              <View style={styles.rowMain}>
                <Text style={styles.rowTitle}>
                  {r.amount} {r.token} · {shortAddress(r.recipient, 4, 4)}
                </Text>
                <Text style={styles.rowSub}>
                  {formatTime(r.time)}
                  {r.note ? ` · ${r.note}` : ''}
                </Text>
                <TouchableOpacity onPress={() => void Linking.openURL(explorerTxUrl(r.signature, network.id))}>
                  <Text style={styles.link}>{shortAddress(r.signature, 8, 8)} ↗</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.rowSide}>
                <Pill label={r.status === 'settled' ? 'Settled' : r.status === 'failed' ? 'Failed' : 'Pending'} kind={r.status} />
                {r.status === 'pending' ? (
                  <TouchableOpacity onPress={() => void recheckReceipt(r.signature)}>
                    <Text style={styles.recheck}>Recheck</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          ))
        )}
      </KCard>

      <KCard>
        <KTitle>On-Chain History</KTitle>
        {!address ? (
          <KHint>Connect your wallet or view an address to see on-chain history.</KHint>
        ) : historyLoading ? (
          <KHint>Loading history…</KHint>
        ) : history.length === 0 ? (
          <KHint>No transactions found for this address on {network.label}.</KHint>
        ) : (
          history.map((tx) => {
            const amountText = tx.tokenDelta
              ? `${tx.tokenDelta.direction === 'send' ? '−' : '+'}${tx.tokenDelta.uiAmountString} USDC`
              : tx.solDeltaLamports !== null && tx.solDeltaLamports !== 0n
                ? `${tx.solDeltaLamports < 0n ? '−' : '+'}${fromBaseUnits(tx.solDeltaLamports < 0n ? -tx.solDeltaLamports : tx.solDeltaLamports, 9)} SOL`
                : '—'
            return (
              <View key={tx.signature} style={styles.row}>
                <View style={styles.rowMain}>
                  <Text style={styles.rowTitle}>
                    {tx.kind === 'send' ? 'Sent' : tx.kind === 'receive' ? 'Received' : 'Other'} · {amountText}
                  </Text>
                  <Text style={styles.rowSub}>{tx.time ? formatTime(tx.time) : 'Time unknown'}</Text>
                  <TouchableOpacity onPress={() => void Linking.openURL(explorerTxUrl(tx.signature, network.id))}>
                    <Text style={styles.link}>{shortAddress(tx.signature, 8, 8)} ↗</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.rowSide}>
                  <Pill label={tx.status === 'success' ? 'Settled' : 'Failed'} kind={tx.status === 'success' ? 'settled' : 'failed'} />
                </View>
              </View>
            )
          })
        )}
        {historyError ? <KError>{historyError}</KError> : null}
        {address ? <KBtn label="Reload History" variant="subtle" onPress={() => void loadHistory()} /> : null}
      </KCard>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingBottom: 32 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  rowMain: { flex: 1, marginRight: 10 },
  rowSide: { alignItems: 'flex-end', gap: 6 },
  rowTitle: { fontFamily: FONT, fontWeight: '700', fontSize: 14, color: C.text },
  rowSub: { fontFamily: FONT, fontSize: 12, color: C.muted, marginTop: 2 },
  link: { fontFamily: FONT, fontSize: 12, color: C.greenDark, marginTop: 4 },
  recheck: { fontFamily: FONT, fontWeight: '700', fontSize: 12, color: C.greenDark },
})
