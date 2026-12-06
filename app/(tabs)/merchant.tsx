// Konekta Mobile — Merchant tab: bill in Rupiah, pay in USDC/SOL at a live
// CoinGecko rate locked for 60 seconds, Solana Pay QR + link, and the rate
// re-quotes automatically when the lock expires.
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { useKonekta } from '@/src/state/konekta'
import { formatIdr, formatIdrDecimal, shortAddress } from '@/src/lib/pay'
import { C, FONT, KBtn, KCard, KError, KField, KHint, KTitle } from '@/components/konekta/ui'
import { KonektaQr } from '@/components/konekta/qr'

type Token = 'SOL' | 'USDC'

export default function MerchantScreen() {
  const { network, connected, address, rates, quote, quoteCountdown, createBill, clearQuote } = useKonekta()
  const [token, setToken] = useState<Token>('SOL')
  const [idr, setIdr] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  const [copied, setCopied] = useState(false)

  const usdcSupported = network.usdcSupported
  const rateText = quote ? formatIdrDecimal(quote.rate) : null

  async function handleCreate() {
    setError(null)
    setWorking(true)
    try {
      const err = await createBill(idr, token, note)
      if (err) setError(err)
    } finally {
      setWorking(false)
    }
  }

  async function copyLink() {
    if (!quote) return
    await Clipboard.setStringAsync(quote.url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!connected) {
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <KCard>
          <KTitle>Merchant Mode</KTitle>
          <KHint>
            Connect your wallet to create bills — bills are paid to your wallet address.
          </KHint>
        </KCard>
      </ScrollView>
    )
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <KCard>
        <KTitle>Merchant Mode</KTitle>
        <KHint>
          Bill a customer in Rupiah — they pay in {usdcSupported ? 'USDC or SOL' : 'SOL'} at the live
          CoinGecko rate. Bills are paid to your wallet address (
          {address ? shortAddress(address, 6, 6) : '—'}).
        </KHint>
        <KField
          label="Bill amount (Rp)"
          placeholder="e.g. 200.000"
          value={idr}
          onChangeText={setIdr}
          keyboardType="numeric"
        />
        <Text style={styles.label}>Pay in</Text>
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
        <KField label="Note (optional)" placeholder="e.g. Coffee" value={note} onChangeText={setNote} />
        <KBtn label="Create Bill & Lock Rate" onPress={() => void handleCreate()} loading={working} />
        {error ? <KError>{error}</KError> : null}
        {!rates ? (
          <KHint>Price unavailable — the bill cannot be created until CoinGecko responds.</KHint>
        ) : null}
      </KCard>

      {quote ? (
        <KCard>
          <KTitle>Bill — Rate Locked</KTitle>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Amount</Text>
            <Text style={styles.detailValue}>
              Rp{formatIdr(quote.idr)} = {quote.cryptoAmount} {quote.token}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Rate</Text>
            <Text style={styles.detailValue}>
              Rp{rateText} / 1 {quote.token}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Rate locked for</Text>
            <Text style={[styles.detailValue, styles.countdown]}>{quoteCountdown}</Text>
          </View>
          <KHint>
            The rate is locked for 60 seconds, then re-quotes automatically from the latest
            CoinGecko rate. Data by CoinGecko.
          </KHint>
          <View style={styles.qrWrap}>
            <KonektaQr value={quote.url} />
          </View>
          <Text style={styles.url} selectable>
            {quote.url}
          </Text>
          <KBtn label={copied ? 'Copied!' : 'Copy Link'} variant="secondary" onPress={() => void copyLink()} />
          <KBtn label="New Bill" variant="subtle" onPress={clearQuote} />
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
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  detailLabel: { fontFamily: FONT, fontSize: 14, color: C.muted },
  detailValue: { fontFamily: FONT, fontWeight: '700', fontSize: 14, color: C.text },
  countdown: { color: C.greenDark },
  qrWrap: { marginTop: 14, marginBottom: 6 },
  url: {
    fontFamily: FONT,
    fontSize: 12,
    color: C.muted,
    marginTop: 6,
    marginBottom: 10,
    lineHeight: 17,
  },
})
