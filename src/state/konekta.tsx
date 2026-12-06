// Konekta Mobile — central app state.
// Ports the Konekta web app's app.js behavior to React Native + Mobile Wallet
// Adapter: network filter (devnet/testnet/mainnet, default devnet), wallet
// connect via MWA, balances, history, send with mainnet safeguards, Merchant
// Mode with a 60s CoinGecko rate lock, bill links, and digital receipts.
// The wallet flow is MWA only (connect + signAndSendTransaction). No Phantom
// deep links, no private key or seed phrase anywhere.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useCluster } from '@/components/cluster/cluster-provider'
import { ClusterNetwork } from '@/components/cluster/cluster-network'
import {
  DEFAULT_NETWORK_ID,
  NETWORKS,
  USDC_DECIMALS,
  SOL_DECIMALS,
  buildReceipt,
  buildSolanaPayUrl,
  explorerTxUrl,
  extractTxSummary,
  getNetwork,
  idrToCrypto,
  isSufficientBalance,
  isValidAddress,
  isValidNetworkId,
  parseBillLink,
  parseIdrAmount,
  quoteExpiresAt,
  quoteRemainingMs,
  isQuoteExpired,
  formatCountdown,
  receiptStatusFromSignatureStatus,
  toBaseUnits,
  validateAmount,
  type NetworkConfig,
  type NetworkId,
  type ParsedBill,
  type Receipt,
  type TxSummary,
} from '@/src/lib/pay'
import { fetchRates as fetchCoinGeckoRates, type Rates } from '@/src/lib/coingecko'
import {
  buildSendTransaction,
  getParsedTransaction,
  getSignatureStatus,
  getSignatures,
  loadBalances as rpcLoadBalances,
  type SendDraft,
} from '@/src/lib/solana'
import {
  addReceipt,
  loadStoredNetwork,
  loadStoredReceipts,
  saveStoredNetwork,
  saveStoredReceipts,
} from '@/src/lib/storage'

const FEE_BUFFER_LAMPORTS = 10_000n
const ATA_RENT_LAMPORTS = 2_039_280n
const PRICE_REFRESH_MS = 60_000

export interface Quote {
  idr: string
  token: 'SOL' | 'USDC'
  cryptoAmount: string
  rate: string
  expiresAt: number
  url: string
  note: string
}

export interface SendResult {
  signature: string
  explorerUrl: string
}

export interface KonektaState {
  network: NetworkConfig
  networkId: NetworkId
  switchNetwork: (id: NetworkId) => Promise<void>
  address: string | null
  connected: boolean
  walletLabel: string
  walletError: string | null
  connectWallet: () => Promise<void>
  disconnectWallet: () => Promise<void>
  viewAddress: (addr: string) => Promise<void>
  solLamports: bigint | null
  usdcRaw: { amount: string; uiAmountString: string } | null
  usdcDecimals: number
  usdcKnown: boolean
  balancesLoading: boolean
  balanceError: string | null
  loadBalances: () => Promise<void>
  history: TxSummary[]
  historyLoading: boolean
  historyError: string | null
  loadHistory: () => Promise<void>
  rates: Rates | null
  ratesError: boolean
  refreshRates: () => Promise<boolean>
  quote: Quote | null
  quoteCountdown: string
  createBill: (idrInput: string, token: 'SOL' | 'USDC', note: string) => Promise<string | null>
  clearQuote: () => void
  receipts: Receipt[]
  recheckReceipt: (signature: string) => Promise<void>
  sendDraft: (SendDraft & { mainnetConfirmed?: boolean }) | null
  sendError: string | null
  sendResult: SendResult | null
  sendReceipt: Receipt | null
  sending: boolean
  showMainnetConfirm: boolean
  reviewSend: (token: 'SOL' | 'USDC', to: string, amountStr: string) => void
  confirmSend: (draftOverride?: SendDraft & { mainnetConfirmed?: boolean }) => Promise<void>
  confirmMainnetSend: () => void
  cancelSend: () => void
  cancelMainnetConfirm: () => void
  billToPay: ParsedBill | null
  billError: string | null
  parseBill: (url: string) => void
  payBill: () => void
  buildPayUrl: (amount: string, token: 'SOL' | 'USDC', label?: string, message?: string) => string
}

const Context = createContext<KonektaState>({} as KonektaState)

export function useKonekta(): KonektaState {
  const value = useContext(Context)
  if (!value || !value.network) throw new Error('useKonekta must be used inside <KonektaProvider />')
  return value
}

function clusterNetworkToId(network: ClusterNetwork): NetworkId {
  if (network === ClusterNetwork.Mainnet) return 'mainnet'
  if (network === ClusterNetwork.Testnet) return 'testnet'
  return 'devnet'
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function KonektaProvider({ children }: { children: ReactNode }) {
  const { accounts, connect, disconnect, connection, signAndSendTransactions } = useMobileWallet()
  const { selectedCluster, clusters, setSelectedCluster } = useCluster()

  const networkId = clusterNetworkToId(selectedCluster.network)
  const network = getNetwork(networkId)
  const connected = (accounts?.length ?? 0) > 0
  const [readOnlyAddress, setReadOnlyAddress] = useState<string | null>(null)
  const address = connected ? accounts![0].address.toString() : readOnlyAddress
  const [walletError, setWalletError] = useState<string | null>(null)

  const [solLamports, setSolLamports] = useState<bigint | null>(null)
  const [usdcRaw, setUsdcRaw] = useState<{ amount: string; uiAmountString: string } | null>(null)
  const [usdcDecimals, setUsdcDecimals] = useState<number>(USDC_DECIMALS)
  const [usdcKnown, setUsdcKnown] = useState(false)
  const [balancesLoading, setBalancesLoading] = useState(false)
  const [balanceError, setBalanceError] = useState<string | null>(null)

  const [history, setHistory] = useState<TxSummary[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)

  const [rates, setRates] = useState<Rates | null>(null)
  const [ratesError, setRatesError] = useState(false)

  const [quote, setQuote] = useState<Quote | null>(null)
  const [quoteCountdown, setQuoteCountdown] = useState('')
  const quoteRef = useRef<Quote | null>(null)
  quoteRef.current = quote

  const [receipts, setReceipts] = useState<Receipt[]>([])
  const [sendDraft, setSendDraft] = useState<(SendDraft & { mainnetConfirmed?: boolean }) | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)
  const [sendResult, setSendResult] = useState<SendResult | null>(null)
  const [sendReceipt, setSendReceipt] = useState<Receipt | null>(null)
  const [sending, setSending] = useState(false)
  const [showMainnetConfirm, setShowMainnetConfirm] = useState(false)
  const [billToPay, setBillToPay] = useState<ParsedBill | null>(null)
  const [billError, setBillError] = useState<string | null>(null)
  const [billNote, setBillNote] = useState('')

  const addressRef = useRef<string | null>(null)
  addressRef.current = address
  const networkRef = useRef<NetworkId>(networkId)
  networkRef.current = networkId
  const connectedRef = useRef(connected)
  connectedRef.current = connected
  const usdcDecimalsRef = useRef(usdcDecimals)
  usdcDecimalsRef.current = usdcDecimals
  const solLamportsRef = useRef(solLamports)
  solLamportsRef.current = solLamports
  const usdcRawRef = useRef(usdcRaw)
  usdcRawRef.current = usdcRaw
  const usdcKnownRef = useRef(usdcKnown)
  usdcKnownRef.current = usdcKnown
  const sendDraftRef = useRef(sendDraft)
  sendDraftRef.current = sendDraft
  const sendingRef = useRef(false)
  const billNoteRef = useRef('')
  billNoteRef.current = billNote

  // ------------------------------------------------------------ init -----
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [storedNetwork, storedReceipts] = await Promise.all([loadStoredNetwork(), loadStoredReceipts()])
      if (cancelled) return
      setReceipts(storedReceipts)
      if (storedNetwork !== networkRef.current) {
        const cluster = clusters.find((c) => clusterNetworkToId(c.network) === storedNetwork)
        if (cluster) setSelectedCluster(cluster)
      }
    })()
    return () => {
      cancelled = true
    }
    // Run once on mount; clusters is stable from the template provider.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // --------------------------------------------------------- balances ----
  const loadBalances = useCallback(async () => {
    const addr = addressRef.current
    if (!addr) return
    const net = networkRef.current
    setBalancesLoading(true)
    setBalanceError(null)
    try {
      const b = await rpcLoadBalances(net, addr)
      setSolLamports(b.solLamports)
      setUsdcRaw(b.usdcRaw)
      setUsdcDecimals(b.usdcDecimals)
      setUsdcKnown(b.usdcKnown)
    } catch (e) {
      setSolLamports(null)
      setUsdcRaw(null)
      setUsdcKnown(false)
      setBalanceError(`Failed to load balance: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setBalancesLoading(false)
    }
  }, [])

  // ---------------------------------------------------------- history ----
  const loadHistory = useCallback(async () => {
    const addr = addressRef.current
    if (!addr) return
    const net = networkRef.current
    setHistoryLoading(true)
    setHistoryError(null)
    try {
      const sigs = await getSignatures(net, addr)
      if (!sigs.length) {
        setHistory([])
        setHistoryLoading(false)
        return
      }
      const rows: TxSummary[] = []
      for (const s of sigs) {
        await sleep(200) // pace calls so the public RPC does not rate-limit
        try {
          const tx = await getParsedTransaction(net, s.signature)
          if (tx) rows.push(extractTxSummary(tx as never, addr, NETWORKS[net].usdcMint ?? undefined))
          else
            rows.push({
              signature: s.signature,
              time: s.blockTime,
              status: s.err ? 'failed' : 'success',
              solDeltaLamports: null,
              tokenDelta: null,
              kind: 'other',
            })
        } catch {
          rows.push({
            signature: s.signature,
            time: s.blockTime,
            status: s.err ? 'failed' : 'success',
            solDeltaLamports: null,
            tokenDelta: null,
            kind: 'other',
          })
        }
      }
      setHistory(rows)
    } catch (e) {
      setHistoryError(`Failed to load history: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setHistoryLoading(false)
    }
  }, [])

  // Reload balances + history whenever the address or network changes.
  const addressKey = address ?? ''
  useEffect(() => {
    if (!addressKey) {
      setSolLamports(null)
      setUsdcRaw(null)
      setUsdcKnown(false)
      setHistory([])
      return
    }
    void loadBalances()
    void loadHistory()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addressKey, networkId])

  // ------------------------------------------------------------ rates ----
  const refreshRates = useCallback(async (): Promise<boolean> => {
    try {
      const r = await fetchCoinGeckoRates()
      setRates(r)
      setRatesError(false)
      return true
    } catch {
      setRatesError(true)
      return false
    }
  }, [])

  useEffect(() => {
    void refreshRates()
    const id = setInterval(() => void refreshRates(), PRICE_REFRESH_MS)
    return () => clearInterval(id)
  }, [refreshRates])

  // ------------------------------------------------------------ wallet ---
  const connectWallet = useCallback(async () => {
    setWalletError(null)
    try {
      await connect()
    } catch (e) {
      const msg = String((e as Error)?.message ?? e)
      setWalletError(/user rejected/i.test(msg) || /4001/.test(msg) ? 'Connection rejected in the wallet.' : `Failed to connect wallet: ${msg}`)
    }
  }, [connect])

  const disconnectWallet = useCallback(async () => {
    try {
      await disconnect()
    } catch {
      // ignore — local state is cleared below either way
    }
    setReadOnlyAddress(null)
    setSolLamports(null)
    setUsdcRaw(null)
    setUsdcKnown(false)
    setHistory([])
    setSendDraft(null)
    setSendResult(null)
    setSendReceipt(null)
    setShowMainnetConfirm(false)
    setBillToPay(null)
    setBillNote('')
    clearQuoteInternal()
    setWalletError(null)
  }, [disconnect])

  const viewAddress = useCallback(async (addr: string) => {
    const a = addr.trim()
    setWalletError(null)
    if (!isValidAddress(a)) {
      setWalletError('Invalid address — it must be 44 base58 characters.')
      return
    }
    if (connectedRef.current) await disconnectWallet()
    setReadOnlyAddress(a)
  }, [disconnectWallet])

  /** Switch networks. ALWAYS disconnects the wallet first: the MWA session is
   * tied to the old network, and the old network's balances/history/receipts
   * must never show up as if they were the new network's data. */
  const switchNetwork = useCallback(
    async (id: NetworkId) => {
      if (!isValidNetworkId(id) || id === networkRef.current) return
      if (connectedRef.current) {
        try {
          await disconnect()
        } catch {
          // ignore
        }
      }
      setReadOnlyAddress(null)
      setSolLamports(null)
      setUsdcRaw(null)
      setUsdcKnown(false)
      setHistory([])
      setSendDraft(null)
      setSendResult(null)
      setSendReceipt(null)
      setShowMainnetConfirm(false)
      setBillToPay(null)
      setBillNote('')
      clearQuoteInternal()
      const cluster = clusters.find((c) => clusterNetworkToId(c.network) === id)
      if (cluster) setSelectedCluster(cluster)
      await saveStoredNetwork(id)
    },
    [clusters, disconnect, setSelectedCluster],
  )

  const walletLabel = connected ? 'Mobile Wallet Adapter' : ''

  // ------------------------------------------------------------ quote ----
  function clearQuoteInternal() {
    setQuote(null)
    setQuoteCountdown('')
  }

  const clearQuote = useCallback(() => {
    clearQuoteInternal()
  }, [])

  const buildQuote = useCallback((idrAmount: string, token: 'SOL' | 'USDC', note: string) => {
    if (!rates) return
    const rate = token === 'USDC' ? rates.usdcIdr : rates.solIdr
    const decimals = token === 'USDC' ? USDC_DECIMALS : SOL_DECIMALS
    const crypto = idrToCrypto(idrAmount, String(rate), decimals)
    const recipient = addressRef.current
    if (!recipient) return
    const url = buildSolanaPayUrl({
      recipient,
      amount: crypto,
      token: token === 'USDC' ? getNetwork(networkRef.current).usdcMint ?? undefined : undefined,
      label: 'Konekta',
      message: note || undefined,
    })
    setQuote({
      idr: idrAmount,
      token,
      cryptoAmount: crypto,
      rate: String(rate),
      expiresAt: quoteExpiresAt(Date.now()),
      url,
      note,
    })
  }, [rates])

  // Quote countdown: tick every second; on expiry, re-quote automatically
  // from the latest CoinGecko rate (or cancel the bill if the rate is gone).
  useEffect(() => {
    if (!quote) return
    const id = setInterval(() => {
      const q = quoteRef.current
      if (!q) return
      if (isQuoteExpired(q.expiresAt, Date.now())) {
        clearInterval(id)
        void (async () => {
          const ok = await refreshRates()
          if (!ok || !quoteRef.current) {
            clearQuoteInternal()
            return
          }
          const current = quoteRef.current
          buildQuote(current.idr, current.token, current.note)
        })()
        return
      }
      setQuoteCountdown(formatCountdown(quoteRemainingMs(q.expiresAt, Date.now())))
    }, 1000)
    return () => clearInterval(id)
  }, [quote, refreshRates, buildQuote])

  const createBill = useCallback(
    async (idrInput: string, token: 'SOL' | 'USDC', note: string): Promise<string | null> => {
      if (!connectedRef.current) return 'Connect your wallet first — bills are paid to your wallet address.'
      const parsed = parseIdrAmount(idrInput)
      if (!parsed.ok) return parsed.error ?? 'Invalid amount.'
      if (token === 'USDC' && !getNetwork(networkRef.current).usdcSupported) {
        return 'USDC is not available on Testnet — choose SOL.'
      }
      let currentRates = rates
      if (!currentRates || Date.now() - currentRates.fetchedAt > PRICE_REFRESH_MS) {
        const ok = await refreshRates()
        if (!ok) return 'Failed to fetch the CoinGecko rate — check your connection, then try again.'
        // refreshRates updated state; re-read via a fresh fetch to be safe
        try {
          currentRates = await fetchCoinGeckoRates()
          setRates(currentRates)
        } catch {
          return 'Failed to fetch the CoinGecko rate — check your connection, then try again.'
        }
      }
      const rate = token === 'USDC' ? currentRates.usdcIdr : currentRates.solIdr
      const decimals = token === 'USDC' ? USDC_DECIMALS : SOL_DECIMALS
      const crypto = idrToCrypto(parsed.amount!, String(rate), decimals)
      const recipient = addressRef.current
      if (!recipient) return 'Connect your wallet first — bills are paid to your wallet address.'
      const url = buildSolanaPayUrl({
        recipient,
        amount: crypto,
        token: token === 'USDC' ? getNetwork(networkRef.current).usdcMint ?? undefined : undefined,
        label: 'Konekta',
        message: note.trim() || undefined,
      })
      setQuote({
        idr: parsed.amount!,
        token,
        cryptoAmount: crypto,
        rate: String(rate),
        expiresAt: quoteExpiresAt(Date.now()),
        url,
        note: note.trim(),
      })
      return null
    },
    [rates, refreshRates],
  )

  // ----------------------------------------------------------- receipts --
  const saveReceipt = useCallback((receipt: Receipt) => {
    setReceipts((prev) => {
      const next = addReceipt(prev, receipt)
      void saveStoredReceipts(next)
      return next
    })
  }, [])

  const recheckReceipt = useCallback(async (signature: string) => {
    const net = networkRef.current
    const status = await pollConfirmationStatus(net, signature, 30_000)
    setReceipts((prev) => {
      const next = prev.map((r) => (r.signature === signature ? { ...r, status } : r))
      void saveStoredReceipts(next)
      return next
    })
  }, [])

  // -------------------------------------------------------------- send ---
  const reviewSend = useCallback((token: 'SOL' | 'USDC', to: string, amountStr: string) => {
    setSendError(null)
    setSendResult(null)
    setSendReceipt(null)
    const net = getNetwork(networkRef.current)
    if (token === 'USDC' && !net.usdcSupported) {
      setSendError('USDC is not available on Testnet — choose SOL.')
      return
    }
    const recipient = to.trim()
    if (!isValidAddress(recipient)) {
      setSendError('Invalid recipient address.')
      return
    }
    if (recipient === addressRef.current) {
      setSendError('Recipient address is the same as your address.')
      return
    }
    const decimals = token === 'USDC' ? usdcDecimalsRef.current : SOL_DECIMALS
    const v = validateAmount(amountStr, decimals)
    if (!v.ok) {
      setSendError(v.error ?? 'Invalid amount.')
      return
    }
    const amountUnits = toBaseUnits(v.normalized!, decimals)
    if (token === 'SOL') {
      if (solLamportsRef.current === null) {
        setSendError('SOL balance unknown — reload your balance first.')
        return
      }
      if (!isSufficientBalance(solLamportsRef.current, amountUnits, FEE_BUFFER_LAMPORTS)) {
        setSendError('Insufficient SOL balance (amount + estimated network fee).')
        return
      }
    } else {
      if (!usdcKnownRef.current || !usdcRawRef.current) {
        setSendError('USDC balance unknown — reload your balance first.')
        return
      }
      if (BigInt(usdcRawRef.current.amount) < amountUnits) {
        setSendError('Insufficient USDC balance.')
        return
      }
      if (solLamportsRef.current === null || solLamportsRef.current < FEE_BUFFER_LAMPORTS + ATA_RENT_LAMPORTS) {
        setSendError('Insufficient SOL balance for the network fee (and possible recipient token-account creation fee).')
        return
      }
    }
    setSendDraft({ token, to: recipient, amountStr: v.normalized!, amountUnits, decimals })
  }, [])

  const cancelSend = useCallback(() => {
    setSendDraft(null)
    setShowMainnetConfirm(false)
    setSendError(null)
  }, [])

  const cancelMainnetConfirm = useCallback(() => {
    setShowMainnetConfirm(false)
  }, [])

  const confirmSend = useCallback(
    async (draftOverride?: SendDraft & { mainnetConfirmed?: boolean }) => {
      const draft = draftOverride ?? sendDraftRef.current
      if (!draft || sendingRef.current) return
      const net = getNetwork(networkRef.current)
      // MAINNET: the extra confirmation is MANDATORY before sending — the
      // regular panel alone is not enough. Show the red panel and stop.
      if (net.isMainnet && !draft.mainnetConfirmed) {
        setShowMainnetConfirm(true)
        return
      }
      const from = addressRef.current
      if (!from) {
        setSendError('Connect your wallet first.')
        return
      }
      setSending(true)
      sendingRef.current = true
      setSendError(null)
      setSendResult(null)
      setSendReceipt(null)
      try {
        const { transaction, minContextSlot } = await buildSendTransaction(net.id, from, draft, connection)
        const signature = await signAndSendTransactions(transaction, minContextSlot)
        await handleSentSignature(signature, draft)
      } catch (e) {
        const msg = String((e as Error)?.message ?? e)
        setSendError(/user rejected/i.test(msg) || /4001/.test(msg) ? 'Cancelled in the wallet — nothing was sent.' : `Failed to send: ${msg}`)
      } finally {
        setSending(false)
        sendingRef.current = false
      }
    },
    [connection, signAndSendTransactions],
  )

  const confirmMainnetSend = useCallback(() => {
    const draft = sendDraftRef.current
    if (!draft) return
    const confirmed = { ...draft, mainnetConfirmed: true }
    setSendDraft(confirmed)
    setShowMainnetConfirm(false)
    void confirmSend(confirmed)
  }, [confirmSend])

  async function handleSentSignature(
    signature: string,
    draft: SendDraft & { mainnetConfirmed?: boolean },
  ) {
    const net = getNetwork(networkRef.current)
    setSendDraft(null)
    setShowMainnetConfirm(false)
    setSendResult({ signature, explorerUrl: explorerTxUrl(signature, net.id) })
    // "Sent ≠ paid": settled only when the signature is confirmed on-chain.
    let status = await pollConfirmationStatus(net.id, signature, 0)
    if (status === 'pending') status = await pollConfirmationStatus(net.id, signature, 30_000)
    const receipt = buildReceipt({
      signature,
      amount: draft.amountStr,
      token: draft.token,
      recipient: draft.to,
      note: draft.note || billNoteRef.current || '',
      status,
      time: Math.floor(Date.now() / 1000),
      network: net.id,
    })
    setBillNote('')
    saveReceipt(receipt)
    setSendReceipt(receipt)
    await Promise.all([loadBalances(), loadHistory()])
  }

  // ---------------------------------------------------------- bill link --
  const parseBill = useCallback((url: string) => {
    setBillError(null)
    setBillToPay(null)
    try {
      const bill = parseBillLink(url.trim(), networkRef.current)
      setBillToPay(bill)
    } catch (e) {
      setBillError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  const payBill = useCallback(() => {
    const bill = billToPay
    if (!bill) return
    if (bill.recipient === addressRef.current) {
      setBillError('This bill is addressed to your own address.')
      return
    }
    setBillNote(bill.message || '')
    setBillToPay(null)
    reviewSend(bill.token, bill.recipient, bill.amount)
  }, [billToPay, reviewSend])

  const buildPayUrl = useCallback(
    (amount: string, token: 'SOL' | 'USDC', label?: string, message?: string): string => {
      const recipient = addressRef.current
      if (!recipient) return ''
      try {
        return buildSolanaPayUrl({
          recipient,
          amount: amount.trim() || undefined,
          token: token === 'USDC' ? getNetwork(networkRef.current).usdcMint ?? undefined : undefined,
          label: label?.trim() || undefined,
          message: message?.trim() || undefined,
        })
      } catch {
        return ''
      }
    },
    [],
  )

  const visibleReceipts = useMemo(
    () => receipts.filter((r) => r.network === networkId),
    [receipts, networkId],
  )

  const value: KonektaState = {
    network,
    networkId,
    switchNetwork,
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
    history,
    historyLoading,
    historyError,
    loadHistory,
    rates,
    ratesError,
    refreshRates,
    quote,
    quoteCountdown,
    createBill,
    clearQuote,
    receipts: visibleReceipts,
    recheckReceipt,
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
    buildPayUrl,
  }

  return <Context.Provider value={value}>{children}</Context.Provider>
}

/** Poll getSignatureStatuses until settled/failed or the timeout elapses. */
async function pollConfirmationStatus(
  networkId: NetworkId,
  signature: string,
  timeoutMs: number,
): Promise<'settled' | 'pending' | 'failed'> {
  if (timeoutMs <= 0) {
    try {
      const info = await getSignatureStatus(networkId, signature)
      return receiptStatusFromSignatureStatus(info === undefined ? null : info)
    } catch {
      return 'pending'
    }
  }
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const info = await getSignatureStatus(networkId, signature)
      const status = receiptStatusFromSignatureStatus(info === undefined ? null : info)
      if (status !== 'pending') return status
    } catch {
      // Transient RPC failure — keep trying until the timeout.
    }
    await sleep(3000)
  }
  return 'pending'
}
