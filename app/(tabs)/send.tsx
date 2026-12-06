// Konekta Mobile — Send tab: pay-from-link (solana: URL), manual send with
// validation + confirmation panel, and the MANDATORY separate red
// confirmation panel before ANY mainnet send ("This transaction uses REAL
// MONEY and cannot be reversed", button "Yes, Send with Real Money").
import { useState } from 'react'
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useKonekta } from '@/src/state/konekta'
import { fromBaseUnits, shortAddress } from '@/src/lib/pay'
import { C, FONT, KBtn, KCard, KError, KField, KHint, KText, KTitle } from '@/components/konekta/ui'

type Token = 'SOL' | 'USDC'

export default function SendScreen() {
  const {
    network,
    connected,
    solLamports,
    usdcRaw,
    sendDraft,
    sendError,
    sendResult,
    sendReceipt,
    sending,
    showMainnetConfirm,
    reviewSend,
    confirmSend,
    confirmMainnetSend,
    cancelSend,
    cancelMainnetConfirm,
    billToPay,
    billError,
    parseBill,
    payBill,
  } = useKonekta()
  const [token, setToken] = useState<Token>('SOL')
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [billLink, setBillLink] = useState('')

  const usdcSupported = network.usdcSupported
  const balanceText =
    token === 'SOL'
      ? solLamports === null
        ? 'Balance: —'
        : `Balance: ${fromBaseUnits(solLamports, 9)} SOL`
      : !usdcSupported
        ? 'USDC is not available on Testnet'
        : usdcRaw === null
          ? 'Balance: —'
          : `Balance: ${usdcRaw.uiAmountString} USDC`
  const feeText =
    token === 'SOL'
      ? 'Estimated fee: ±0.000005 SOL.'
      : 'Estimated fee: ±0.00204 SOL (incl. possible recipient token-account creation fee).'

  function handleReview() {
    reviewSend(token, to, amount)
  }

  if (!connected) {
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <KCard>
          <KTitle>Send</KTitle>
          <KHint>
            Connect your wallet on the Balance tab to send. Read-only mode cannot send.
          </KHint>
        </KCard>
      </ScrollView>
    )
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <KCard>
        <KTitle>Pay from a Bill Link</KTitle>
        <KField
          label="Bill link (solana: URL)"
          placeholder="solana:…?amount=…"
          value={billLink}
          onChangeText={setBillLink}
        />
        <KBtn label="View Bill" variant="secondary" onPress={() => parseBill(billLink)} />
        {billError ? <KError>{billError}</KError> : null}
        {billToPay ? (
          <View style={styles.billBox}>
            <KText>
              <Text style={styles.bold}>Pay {billToPay.amount} {billToPay.token}</Text>
              {'\n'}To: {shortAddress(billToPay.recipient, 6, 6)}
              {billToPay.label ? `\n${billToPay.label}` : ''}
              {billToPay.message ? `\n${billToPay.message}` : ''}
            </KText>
            <KBtn label="Pay This Bill" onPress={payBill} />
          </View>
        ) : null}
      </KCard>

      <KCard>
        <KTitle>Send</KTitle>
        <Text style={styles.label}>Token</Text>
        <View style={styles.tokenRow}>
          {(['SOL', 'USDC'] as Token[]).map((t) => {
            const disabled = t === 'USDC' && !usdcSupported
            return (
              <TouchableOpacity
                key={t}
                style={[styles.tokenBtn, token === t ? styles.tokenBtnActive : null, disabled ? styles.tokenBtnDisabled : null]}
                onPress={() => !disabled && setToken(t)}
                disabled={disabled}
              >
                <Text style={[styles.tokenText, token === t ? styles.tokenTextActive : null]}>{t}</Text>
              </TouchableOpacity>
            )
          })}
        </View>
        {!usdcSupported ? <KHint>USDC is not available on Testnet (Circle does not issue USDC on Solana Testnet).</KHint> : null}
        <KField label="Recipient address" placeholder="Paste the recipient's Solana address…" value={to} onChangeText={setTo} />
        <KField
          label="Amount"
          placeholder={token === 'SOL' ? 'e.g. 0.25' : 'e.g. 10'}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          hint={balanceText}
        />
        <KHint>{feeText}</KHint>
        <KBtn label="Review Send" onPress={handleReview} />
        {sendError ? <KError>{sendError}</KError> : null}
      </KCard>

      {sendDraft ? (
        <KCard>
          <KTitle>Confirm Send</KTitle>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Token</Text>
            <Text style={styles.detailValue}>{sendDraft.token}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Amount</Text>
            <Text style={styles.detailValue}>{sendDraft.amountStr} {sendDraft.token}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>To</Text>
            <Text style={styles.detailValue}>{shortAddress(sendDraft.to, 6, 6)}</Text>
          </View>
          <KHint>
            The transaction will be signed in your wallet. Check the address and amount before
            confirming.
          </KHint>
          <KBtn label="Confirm & Send" onPress={() => void confirmSend()} loading={sending} />
          <KBtn label="Cancel" variant="subtle" onPress={cancelSend} />
        </KCard>
      ) : null}

      {showMainnetConfirm && sendDraft ? (
        <View style={styles.mainnetBox}>
          <Text style={styles.mainnetTitle}>This transaction uses REAL MONEY and cannot be reversed.</Text>
          <KText>
            You are about to send {sendDraft.amountStr} {sendDraft.token} to {shortAddress(sendDraft.to, 6, 6)} on
            Mainnet. This uses real SOL/USDC and cannot be undone.
          </KText>
          <KBtn label="Yes, Send with Real Money" variant="danger" onPress={confirmMainnetSend} loading={sending} />
          <KBtn label="Cancel" variant="dangerOutline" onPress={cancelMainnetConfirm} />
        </View>
      ) : null}

      {sendResult ? (
        <KCard>
          <KTitle>Sent</KTitle>
          <KText>Signature: {shortAddress(sendResult.signature, 8, 8)}</KText>
          <KHint>
            {sendReceipt
              ? `Receipt saved: ${sendReceipt.status === 'settled' ? 'Settled' : sendReceipt.status === 'failed' ? 'Failed' : 'Pending — sent does not mean paid.'}`
              : 'Waiting for on-chain confirmation…'}
          </KHint>
          <KBtn
            label="View in Explorer"
            variant="secondary"
            onPress={() => void Linking.openURL(sendResult.explorerUrl)}
          />
        </KCard>
      ) : null}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingBottom: 32 },
  label: { fontFamily: FONT, fontWeight: '600', fontSize: 13, color: C.text, marginBottom: 6 },
  tokenRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tokenBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  tokenBtnActive: { borderColor: C.green, backgroundColor: C.greenBg },
  tokenBtnDisabled: { opacity: 0.45 },
  tokenText: { fontFamily: FONT, fontWeight: '600', fontSize: 15, color: C.text },
  tokenTextActive: { color: C.greenDark, fontWeight: '700' },
  billBox: { marginTop: 12, backgroundColor: C.greenBg, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: C.greenBorder },
  bold: { fontWeight: '700' },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  detailLabel: { fontFamily: FONT, fontSize: 14, color: C.muted },
  detailValue: { fontFamily: FONT, fontWeight: '700', fontSize: 14, color: C.text },
  mainnetBox: {
    backgroundColor: C.redBg,
    borderWidth: 2,
    borderColor: C.red,
    borderRadius: 18,
    padding: 18,
    marginBottom: 16,
  },
  mainnetTitle: { fontFamily: FONT, fontWeight: '800', fontSize: 16, color: C.red, marginBottom: 8, lineHeight: 22 },
})
