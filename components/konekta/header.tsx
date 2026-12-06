// Konekta Mobile — header shared by all tabs: brand + network filter +
// network pill + the mainnet warning box (the same hard safeguards as the
// Konekta web app: red "MAINNET · REAL MONEY" pill, red warning box).
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useKonekta } from '@/src/state/konekta'
import { C, FONT, Pill } from './ui'
import type { NetworkId } from '@/src/lib/pay'

const NETWORKS: Array<{ id: NetworkId; label: string }> = [
  { id: 'devnet', label: 'Devnet' },
  { id: 'testnet', label: 'Testnet' },
  { id: 'mainnet', label: 'Mainnet' },
]

export function KonektaHeader() {
  const { network, networkId, switchNetwork } = useKonekta()
  const isMainnet = network.isMainnet
  return (
    <View>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.logo}>
            <Text style={styles.logoText}>K</Text>
          </View>
          <View>
            <Text style={styles.name}>Konekta</Text>
            <Text style={styles.tagline}>Solana Pay · Mobile Wallet Adapter</Text>
          </View>
          <View style={styles.pillWrap}>
            <Pill
              label={isMainnet ? 'MAINNET · REAL MONEY' : network.label.toUpperCase()}
              kind={networkId}
            />
          </View>
        </View>
        <View style={styles.filter} testID="network-filter">
          {NETWORKS.map((n) => (
            <TouchableOpacity
              key={n.id}
              style={[styles.filterBtn, networkId === n.id ? styles.filterBtnActive : null]}
              onPress={() => void switchNetwork(n.id)}
              testID={`network-${n.id}`}
            >
              <Text style={[styles.filterText, networkId === n.id ? styles.filterTextActive : null]}>
                {n.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      {isMainnet ? (
        <View style={styles.warnBox}>
          <Text style={styles.warnTitle}>MAINNET · REAL MONEY</Text>
          <Text style={styles.warnText}>
            Transactions on Mainnet use real SOL and USDC. They cannot be reversed. Double-check the
            recipient address and the amount before you send.
          </Text>
        </View>
      ) : (
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>{network.faucetHint}</Text>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: C.navy,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center' },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  logoText: { fontFamily: FONT, fontWeight: '800', fontSize: 22, color: '#fff' },
  name: { fontFamily: FONT, fontWeight: '800', fontSize: 20, color: '#fff' },
  tagline: { fontFamily: FONT, fontSize: 12, color: '#b8c4d4' },
  pillWrap: { marginLeft: 'auto' },
  filter: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    padding: 4,
    marginTop: 14,
  },
  filterBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 9,
  },
  filterBtnActive: { backgroundColor: '#fff' },
  filterText: { fontFamily: FONT, fontWeight: '600', fontSize: 13, color: '#d7dee8' },
  filterTextActive: { color: C.navy, fontWeight: '700' },
  warnBox: {
    backgroundColor: C.redBg,
    borderWidth: 1,
    borderColor: C.redBorder,
    borderRadius: 14,
    padding: 12,
    marginHorizontal: 16,
    marginTop: 12,
  },
  warnTitle: { fontFamily: FONT, fontWeight: '800', fontSize: 13, color: C.red, marginBottom: 4 },
  warnText: { fontFamily: FONT, fontSize: 13, color: '#5f2120', lineHeight: 18 },
  infoBox: {
    backgroundColor: C.greenBg,
    borderWidth: 1,
    borderColor: C.greenBorder,
    borderRadius: 14,
    padding: 12,
    marginHorizontal: 16,
    marginTop: 12,
  },
  infoText: { fontFamily: FONT, fontSize: 13, color: '#14532d', lineHeight: 18 },
})
