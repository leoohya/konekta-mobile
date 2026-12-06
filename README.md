# Konekta Mobile

A **native Android** Solana payment app — Balance, Send, Receive, Merchant Mode, and History — built with Expo + React Native + Mobile Wallet Adapter. It ports the [Konekta web app](https://github.com/leoohya/konekta) (a Solana Pay PWA) to a real native app for the **CoinGecko × Superteam Long Tail hackathon, Seeker Mobile Apps track**.

- **CoinGecko is core, not a footnote:** live SOL/USDC prices (IDR + USD, 24h change) drive every fiat conversion in the app — the Balance price display, the Merchant Mode bill conversion, and the 60-second rate lock. Every price shown is labeled "Data by CoinGecko".
- **Wallet flow via Mobile Wallet Adapter (MWA) only** — connect + signAndSendTransaction. Works on an Android emulator with Solana Mobile's Fake Wallet. No Phantom deep links, no WebView wrapper, no PWA packaging.
- **Networks:** Devnet / Testnet / Mainnet (default Devnet). Switching networks disconnects the wallet and hides old-network balances, history, and receipts. Mainnet has hard safeguards: a red "MAINNET · REAL MONEY" pill, a red warning box, and a **separate red confirmation panel** before any mainnet send.
- **Merchant Mode:** bill a customer in Rupiah; they pay in USDC or SOL at the live CoinGecko rate, locked for 60 seconds with a countdown, as a Solana Pay QR code + link. Digital receipts are stored on-device (max 20, newest first).
- **Testnet is SOL-only:** Circle does not issue USDC on the Solana Testnet cluster, so USDC is disabled on Testnet (verified against Circle's official contract list and the testnet RPC).

## Setup

Prerequisites: Node 20+, JDK 17, Android SDK (API 34) — or just use the GitHub Actions workflow, which builds the APK for you.

```bash
npm install
npm test            # unit tests (pure logic: amounts, conversions, rate lock, networks, safeguards)
npx tsc --noEmit    # type check
npm run android     # run on a connected device/emulator (dev client)
```

Build the APK:

```bash
npx expo prebuild --platform android
./android/gradlew :app:assembleRelease
# APK: android/app/build/outputs/apk/release/app-release.apk
```

Or grab the ready-made APK from the [v0.2.0 release](https://github.com/leoohya/konekta-mobile/releases/tag/v0.2.0) (`run16-apk.zip` — unzip it to get `app-release.apk`, a verified release build: Maestro 3/3 passed on the CI emulator, wallet connect via MWA + Fake Wallet verified).

Or push to `main` — the workflow in `.github/workflows/build-apk.yml` type-checks, tests, builds the APK, and (best-effort) boots an emulator with Fake Wallet, runs Maestro flows for screenshots, and records a demo video. Download the APK from the workflow's `konekta-mobile-apk` artifact.

## Environment variables

None. The app uses only the **public CoinGecko API** (no key) and public Solana RPC endpoints. `.env.example` exists to document that explicitly — there is no key to configure, and no key may ever be added to the repo or the APK (the track disqualifies leaked keys).

## How CoinGecko API is used

The app calls the public endpoint (no API key, no account):

```
GET https://api.coingecko.com/api/v3/simple/price?ids=solana,usd-coin&vs_currencies=idr,usd&include_24hr_change=true
```

- **Balance tab — SOL Price card:** live SOL price in IDR and USD + 24h change, auto-refreshed every 60s, labeled "Data by CoinGecko".
- **Balance amounts:** SOL and USDC balances are shown with their Rupiah/USD value converted at the live rate.
- **Merchant Mode:** the bill amount in Rupiah is converted to USDC/SOL with exact BigInt arithmetic, **rounded down** (the buyer never overpays), at the rate locked when the bill is created. The rate lock lasts 60 seconds with a visible countdown; on expiry it re-quotes automatically from the latest CoinGecko rate, or cancels the bill with a clear error if the rate cannot be fetched.
- **Failure behavior:** if CoinGecko is unreachable, the app shows "price unavailable" and refuses to create a bill — it never invents a price.
- **Attribution:** "Data by CoinGecko" appears wherever a price is shown.

Implementation: `src/lib/coingecko.ts` (fetch with retries + parsing) and `src/state/konekta.tsx` (refresh loop, quote lock).

## How Solana Mobile is used

- **Template:** started from the official Solana Mobile template — `npx solana-mobile@latest create konekta-mobile -t expo-web3js-wallet` (Expo + React Native + web3.js).
- **Mobile Wallet Adapter (MWA):** the app connects with `@wallet-ui/react-native-web3js` (`connect()` → authorize) and sends with `signAndSendTransactions()` on a `VersionedTransaction` (SOL `SystemProgram.transfer`; USDC `createAssociatedTokenAccountInstruction` + `createTransferCheckedInstruction` when the recipient's token account does not exist yet). The app never holds keys — the wallet signs.
- **Fake Wallet:** the CI emulator job installs Solana Mobile's Fake Wallet (`npx solana-mobile@latest device install fakewallet`) so the connect flow works on an emulator without a Seeker phone.
- **No dApp Store listing is required to submit** — this app is submitted as a repo + APK + demo video.

## Screenshots

> Captured by the CI emulator job (Maestro flows in `.maestro/`) on run #16 — the wallet connect, balance with live SOL price, merchant, receive, and history screens, all from the verified release build.

| Balance | Merchant | Receive | History |
| --- | --- | --- | --- |
| ![Balance](docs/screenshots/01-balance.png) | ![Merchant](docs/screenshots/02-merchant.png) | ![Receive](docs/screenshots/03-receive.png) | ![History](docs/screenshots/04-history.png) |

## What was built from 1 Dec onwards

The entire app is new work, built 6 Dec 2026 for this hackathon. It descends from the Konekta web PWA (a Solana Pay payment app built 5–6 Dec 2026 at https://github.com/leoohya/konekta): the five tabs, the Merchant Mode with its 60-second rate lock, the network filter with mainnet safeguards, and the exact conversion/validation logic were ported faithfully from that web app — but **every line of the mobile app is new**: a native React Native + Expo app on the official Solana Mobile template, MWA instead of Phantom deep links, AsyncStorage instead of localStorage, and native QR rendering. Nothing in this repo is a wrapped web app.

## Networks

| Network | RPC | USDC |
| --- | --- | --- |
| Devnet (default) | https://api.devnet.solana.com | `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` (6 decimals) |
| Testnet | https://api.testnet.solana.com | **none** — Circle does not issue USDC on Solana Testnet |
| Mainnet | https://api.mainnet-beta.solana.com | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` (6 decimals) |

## Known limits

- No real transactions were sent during development; the send flow is verified by unit tests + the CI build, and the MWA connect + Fake Wallet flow is exercised by the CI emulator job — run #16 passed all Maestro flows (3/3) including the wallet connect, and the demo video shows it. It has not been run on a physical Seeker phone.
- A mainnet send has never been tested with real funds (and must not be — the red confirmation panel is the safeguard).
- Screenshots and the demo video come from CI (see above); the wallet demo video (`konekta-demo-wallet.mp4`, 136s) is recorded separately after the main Maestro run, once the app is warm — it shows the full connect flow with no ANR dialog. The main run's recording (`konekta-demo.mp4`) still starts with an ANR dialog and is not the demo video.
