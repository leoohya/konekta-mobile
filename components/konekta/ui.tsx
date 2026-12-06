// Konekta Mobile — shared UI primitives (brand: navy #101c2e + green #19a974,
// Plus Jakarta Sans, same visual language as the Konekta web app).
import type { ReactNode } from 'react'
import { StyleSheet, Text, TextInput, TouchableOpacity, View, type TextInputProps } from 'react-native'

export const C = {
  navy: '#101c2e',
  green: '#19a974',
  greenDark: '#148a5f',
  bg: '#f4f6f8',
  card: '#ffffff',
  text: '#1c2433',
  muted: '#5b6472',
  border: '#e3e6ea',
  red: '#c62828',
  redBg: '#fdecea',
  redBorder: '#f5c6cb',
  amber: '#8a5a00',
  amberBg: '#fff4e0',
  amberBorder: '#ffe0a3',
  greenBg: '#e8f7f0',
  greenBorder: '#bfe9d8',
}

export const FONT = 'PlusJakartaSans'

export function KCard({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[styles.card, style]}>{children}</View>
}

export function KTitle({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>
}

export function KText({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[styles.text, style]}>{children}</Text>
}

export function KHint({ children }: { children: ReactNode }) {
  return <Text style={styles.hint}>{children}</Text>
}

export function KError({ children }: { children: ReactNode }) {
  return <Text style={styles.error}>{children}</Text>
}

export function KField({
  label,
  hint,
  ...inputProps
}: { label: string; hint?: string } & TextInputProps) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        placeholderTextColor="#9aa3af"
        autoCapitalize="none"
        autoCorrect={false}
        {...inputProps}
      />
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  )
}

type BtnVariant = 'primary' | 'secondary' | 'danger' | 'dangerOutline' | 'subtle'

export function KBtn({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
}: {
  label: string
  onPress: () => void
  variant?: BtnVariant
  disabled?: boolean
  loading?: boolean
}) {
  const isDisabled = disabled || loading
  return (
    <TouchableOpacity
      style={[styles.btn, styles[`btn_${variant}`], isDisabled ? styles.btnDisabled : null]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.85}
    >
      <Text style={[styles.btnText, styles[`btnText_${variant}`]]}>{loading ? 'Please wait…' : label}</Text>
    </TouchableOpacity>
  )
}

/** Small colored pill (network badge / status badge). */
export function Pill({ label, kind }: { label: string; kind: 'devnet' | 'testnet' | 'mainnet' | 'settled' | 'pending' | 'failed' }) {
  return (
    <View style={[styles.pill, styles[`pill_${kind}`]]}>
      <Text style={[styles.pillText, styles[`pillText_${kind}`]]}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: C.card,
    borderRadius: 18,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: C.border,
  },
  title: {
    fontFamily: FONT,
    fontWeight: '700',
    fontSize: 16,
    color: C.text,
    marginBottom: 8,
  },
  text: {
    fontFamily: FONT,
    fontSize: 14,
    color: C.text,
    lineHeight: 20,
  },
  hint: {
    fontFamily: FONT,
    fontSize: 13,
    color: C.muted,
    lineHeight: 18,
  },
  error: {
    fontFamily: FONT,
    fontSize: 13,
    color: C.red,
    lineHeight: 18,
    marginTop: 8,
  },
  fieldWrap: { marginBottom: 12 },
  label: {
    fontFamily: FONT,
    fontWeight: '600',
    fontSize: 13,
    color: C.text,
    marginBottom: 6,
  },
  input: {
    fontFamily: FONT,
    fontSize: 15,
    color: C.text,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  fieldHint: {
    fontFamily: FONT,
    fontSize: 12,
    color: C.muted,
    marginTop: 4,
    lineHeight: 16,
  },
  btn: {
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  btn_primary: { backgroundColor: C.green },
  btn_secondary: { backgroundColor: C.navy },
  btn_danger: { backgroundColor: C.red },
  btn_dangerOutline: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: C.red },
  btn_subtle: { backgroundColor: '#eef1f4' },
  btnDisabled: { opacity: 0.5 },
  btnText: { fontFamily: FONT, fontWeight: '700', fontSize: 15 },
  btnText_primary: { color: '#fff' },
  btnText_secondary: { color: '#fff' },
  btnText_danger: { color: '#fff' },
  btnText_dangerOutline: { color: C.red },
  btnText_subtle: { color: C.text },
  pill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  pillText: { fontFamily: FONT, fontWeight: '700', fontSize: 11, letterSpacing: 0.4 },
  pill_devnet: { backgroundColor: C.greenBg, borderWidth: 1, borderColor: C.greenBorder },
  pillText_devnet: { color: C.greenDark },
  pill_testnet: { backgroundColor: C.amberBg, borderWidth: 1, borderColor: C.amberBorder },
  pillText_testnet: { color: C.amber },
  pill_mainnet: { backgroundColor: C.redBg, borderWidth: 1, borderColor: C.redBorder },
  pillText_mainnet: { color: C.red },
  pill_settled: { backgroundColor: C.greenBg, borderWidth: 1, borderColor: C.greenBorder },
  pillText_settled: { color: C.greenDark },
  pill_pending: { backgroundColor: C.amberBg, borderWidth: 1, borderColor: C.amberBorder },
  pillText_pending: { color: C.amber },
  pill_failed: { backgroundColor: C.redBg, borderWidth: 1, borderColor: C.redBorder },
  pillText_failed: { color: C.red },
})
