// Konekta Mobile — Solana Pay QR code (react-native-qrcode-svg).
import { View, StyleSheet } from 'react-native'
import QRCode from 'react-native-qrcode-svg'

export function KonektaQr({ value, size = 220 }: { value: string; size?: number }) {
  return (
    <View style={styles.wrap}>
      <QRCode value={value} size={size} color="#101c2e" backgroundColor="#ffffff" ecl="M" />
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e3e6ea',
  },
})
