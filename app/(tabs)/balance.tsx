// Konekta Mobile — Balance tab: wallet connect (MWA), SOL + USDC balances,
// live SOL price from CoinGecko (IDR/USD + 24h change), read-only address view.
import { useState } from 'react'
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { useKonekta } from '@/src/state/konekta'
import { explorerAddressUrl, lamportsToSol, shortAddress } from '@/src/lib/pay'
import { formatChange24h, formatIdrPrice, formatUsd } from '@/src/lib/coingecko'
import { C, FONT, KBtn, KCard, KError, KField, KHint, KText, KTitle } from '@/components/konekta/ui'

export default function BalanceScreen() {
  const {
    address,
    connected,
    walletLabel,
    walletError,
    connectWallet,
    disconnectWallet,
    viewAddress,
    solLamports,
    usdcRaw,
    usdcDecimals,
    usdcKnown,
    balancesLoading,
    balanceError,
    loadBalances,
    rates,
    ratesError,
    refreshRates,
    network,
  } = useKonekta()
  const [viewInput, setViewInput] = useState('')
  const [copied, setCopied] = useState(false)

  const solAmount = solLamports === null ? null : lamportsToSol(solLamports)
  const solValueIdr = solAmount && rates ? Number(solAmount) * rates.solIdr : null
  const solValueUsd = solAmount && rates ? Number(solAmount) * rates.solUsd : null
  const usdcAmount = usdcRaw ? usdcRaw.uiAmountString : null
  const usdcValueIdr = usdcAmount && rates ? Number(usdcAmount) * rates.usdcIdr : null

  async function copyAddress() {
    if (!address) return
    await Clipboard.setStringAsync(address)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <KCard>
        <KTitle>Wallet</KTitle>
        {address ? (
          <View>
            <KText style={styles.address}>{shortAddress(address, 8, 8)}</KText>
            <KHint>
              {connected ? `Connected via ${walletLabel}` : 'Read-only view — no wallet connected.'}
            </KHint>
            <View style={styles.row}>
              <View style={styles.flex}>
                <KBtn label={copied ? 'Copied!' : 'Copy Address'} variant="subtle" onPress={() => void copyAddress()} />
              </View>
              <View style={styles.flex}>
                <KBtn
                  label="View in Explorer"
                  variant="subtle"
                  onPress={() => void Linking.openURL(explorerAddressUrl(address, network.id))}
                />
              </View>
            </View>
            <KBtn label="Disconnect" variant="secondary" onPress={() => void disconnectWallet()} />
          </View>
        ) : (
          <View>
            <KHint>Connect your wallet with Mobile Wallet Adapter to send and receive.</KHint>
            <KBtn label="Connect Wallet" onPress={() => void connectWallet()} />
            <Text style={styles.or}>or view an address (read-only)</Text>
            <KField
              label="Wallet address"
              placeholder="Paste a Solana address…"
              value={viewInput}
              onChangeText={setViewInput}
            />
            <KBtn
              label="View Balance & History"
              variant="secondary"
              onPress={() => void viewAddress(viewInput)}
            />
          </View>
        )}
        {walletError ? <KError>{walletError}</KError> : null}
      </KCard>

      <KCard>
        <KTitle>Balance</KTitle>
        {address ? (
          <View>
            <View style={styles.balanceRow}>
              <Text style={styles.balanceLabel}>SOL</Text>
              <Text style={styles.balanceValue}>
                {balancesLoading ? 'Loading…' : solAmount === null ? '—' : solAmount}
              </Text>
            </View>
            {solValueIdr !== null && solValueUsd !== null ? (
              <Text style={styles.fiatValue}>
                ≈ {formatIdrPrice(solValueIdr)} · {formatUsd(solValueUsd)}
              </Text>
            ) : null}
            <View style={[styles.balanceRow, styles.usdcRow]}>
              <Text style={styles.balanceLabel}>USDC</Text>
              <Text style={styles.balanceValue}>
                {!network.usdcSupported
                  ? 'Not available on Testnet'
                  : balancesLoading
                    ? 'Loading…'
                    : !usdcKnown
                      ? '—'
                      : usdcAmount ?? '0'}
              </Text>
            </View>
            {usdcValueIdr !== null && network.usdcSupported ? (
              <Text style={styles.fiatValue}>≈ {formatIdrPrice(usdcValueIdr)}</Text>
            ) : null}
            <KHint>USDC decimals: {usdcDecimals} (checked live from the token mint).</KHint>
            <KBtn label="Reload Balance" variant="subtle" onPress={() => void loadBalances()} />
            {balanceError ? <KError>{balanceError}</KError> : null}
          </View>
        ) : (
          <KHint>Connect your wallet or view an address to see its balance.</KHint>
        )}
      </KCard>

      <KCard>
        <KTitle>SOL Price</KTitle>
        {rates ? (
          <View>
            <Text style={styles.price}>{formatIdrPrice(rates.solIdr)}</Text>
            <Text style={styles.priceUsd}>
              {formatUsd(rates.solUsd)}
              {rates.solUsdChange24h !== null ? (
                <Text style={{ color: rates.solUsdChange24h >= 0 ? C.greenDark : C.red }}>
                  {'  '}({formatChange24h(rates.solUsdChange24h)})
                </Text>
              ) : null}
            </Text>
            <KHint>24h change · Auto-refreshes every 60s</KHint>
            <KHint>Data by CoinGecko</KHint>
            <KBtn label="Refresh Price" variant="subtle" onPress={() => void refreshRates()} />
          </View>
        ) : (
          <View>
            <KHint>Price unavailable — {ratesError ? 'could not reach CoinGecko.' : 'loading…'}</KHint>
            <KBtn label="Retry" variant="subtle" onPress={() => void refreshRates()} />
          </View>
        )}
      </KCard>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingBottom: 32 },
  address: { fontFamily: FONT, fontWeight: '700', fontSize: 17, color: C.text, marginBottom: 4 },
  row: { flexDirection: 'row', gap: 8, marginTop: 10 },
  flex: { flex: 1 },
  or: { fontFamily: FONT, fontSize: 13, color: C.muted, textAlign: 'center', marginTop: 14, marginBottom: 6 },
  balanceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  balanceLabel: { fontFamily: FONT, fontWeight: '700', fontSize: 16, color: C.text },
  balanceValue: { fontFamily: FONT, fontWeight: '700', fontSize: 20, color: C.text },
  usdcRow: { marginTop: 12 },
  fiatValue: { fontFamily: FONT, fontSize: 13, color: C.muted, textAlign: 'right', marginTop: 2 },
  price: { fontFamily: FONT, fontWeight: '800', fontSize: 26, color: C.text },
  priceUsd: { fontFamily: FONT, fontSize: 15, color: C.text, marginTop: 4, marginBottom: 6 },
})
