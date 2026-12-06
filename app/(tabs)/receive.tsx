// Konekta Mobile — Receive tab: Solana Pay QR code + link.
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { useKonekta } from '@/src/state/konekta'
import { validateAmount } from '@/src/lib/pay'
import { C, FONT, KBtn, KCard, KError, KField, KHint, KText, KTitle } from '@/components/konekta/ui'
import { KonektaQr } from '@/components/konekta/qr'

type Token = 'SOL' | 'USDC'

export default function ReceiveScreen() {
  const { network, address, buildPayUrl } = useKonekta()
  const [token, setToken] = useState<Token>('SOL')
  const [amount, setAmount] = useState('')
  const [label, setLabel] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const usdcSupported = network.usdcSupported
  const maxDecimals = token === 'USDC' ? 6 : 9
  const amountOk = amount.trim() === '' || validateAmount(amount, maxDecimals, { allowZero: true }).ok
  const url = address && amountOk ? buildPayUrl(amount, token, label, message) : ''
  const showError = amount.trim() !== '' && !amountOk ? 'Invalid amount.' : error

  async function copyLink() {
    if (!url) return
    await Clipboard.setStringAsync(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!address) {
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <KCard>
          <KTitle>Receive</KTitle>
          <KHint>Connect your wallet or view an address on the Balance tab to generate a payment QR.</KHint>
        </KCard>
      </ScrollView>
    )
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <KCard>
        <KTitle>Receive</KTitle>
        <KText style={styles.address}>{address}</KText>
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
        <KField
          label="Amount (optional)"
          placeholder={token === 'SOL' ? 'e.g. 0.25' : 'e.g. 10'}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
        />
        <KField label="Label (optional)" placeholder="e.g. Konekta" value={label} onChangeText={setLabel} />
        <KField label="Message (optional)" placeholder="e.g. Coffee payment" value={message} onChangeText={setMessage} />
        {showError ? <KError>{showError}</KError> : null}
        <KHint>Leave the amount empty to let the payer choose.</KHint>
      </KCard>

      <KCard>
        <KTitle>Payment QR</KTitle>
        {url ? (
          <View>
            <KonektaQr value={url} />
            <Text style={styles.url} selectable>
              {url}
            </Text>
            <KBtn label={copied ? 'Copied!' : 'Copy Link'} variant="secondary" onPress={() => void copyLink()} />
          </View>
        ) : (
          <KHint>Enter a valid amount to generate the QR code.</KHint>
        )}
      </KCard>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingBottom: 32 },
  address: { fontSize: 13, color: C.muted, marginBottom: 12 },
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
  url: {
    fontFamily: FONT,
    fontSize: 12,
    color: C.muted,
    marginTop: 14,
    marginBottom: 10,
    lineHeight: 17,
  },
})
