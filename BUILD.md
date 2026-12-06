# Konekta Mobile — Build Log

Native Android port of the Konekta Solana payment web app for the CoinGecko ×
Superteam Long Tail hackathon, **Seeker Mobile Apps track**. Built 6 Dec 2026.
Deadline 15 Dec 2026 23:59 UTC; results 22 Dec 2026.

> Build only — no submit, no GitHub push from this session. The parent creates
> the repo (`leoohya/konekta-mobile`), pushes this code, and runs CI. The user
> presses submit on Superteam Earn (target 14 Dec).

## Track rules (verified 6 Dec 2026, official listing)

Source: https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data

- Native Android only, from the official template (`npx solana-mobile@latest create`, template `expo-web3js-wallet`). Wrapped web apps/PWAs rejected.
- Wallet flow via Mobile Wallet Adapter only (connect + signAndSendTransaction). Works on an emulator with Solana Mobile's Fake Wallet; no Seeker phone needed.
- CoinGecko API must be CORE, attributed wherever shown. Public API only — **no key anywhere** (a leaked key disqualifies the entry).
- Submit pack: public repo + installable APK (README link) + demo video ≤ 3 min + README (setup, `.env.example`, "How CoinGecko API is used", "How Solana Mobile is used", 2–4 screenshots, "what was built from 1 Dec onwards").

## What was built

`~/workspace/konekta-mobile/` (Expo ~58, React Native 0.88, React 19.3, TypeScript strict, `@solana/web3.js` 1.99, `@solana/spl-token` 0.4.15, `@wallet-ui/react-native-web3js` 4.4.1).

- `src/lib/pay.ts` — faithful TS port of the web app's `lib/pay.js`: networks (devnet/testnet/mainnet, verified USDC mints, testnet has no USDC), base58, amount validation, Solana Pay URL build/parse, Rupiah parsing + BigInt IDR→crypto (rounded down), 60s quote lock, bill links, receipts, display helpers, `extractTxSummary`. Hand-rolled query strings + manual date formatting (no `URLSearchParams`/`Intl` in Hermes).
- `src/lib/coingecko.ts` — public simple/price fetch (retries, `include_24hr_change`), parsing, USD/IDR/change formatters. No key.
- `src/lib/solana.ts` — raw JSON-RPC over fetch with retries (429/5xx), balances, signatures, parsed transactions, signature statuses, `VersionedTransaction` building (SOL transfer; USDC ATA creation + TransferChecked), confirmation polling.
- `src/lib/storage.ts` — AsyncStorage: network choice + receipts (max 20, legacy Indonesian statuses migrated).
- `src/state/konekta.tsx` — `KonektaProvider`: network filter (switch disconnects the wallet), MWA connect/disconnect, read-only address view, balances, history, CoinGecko refresh loop (60s), Merchant quote lock with countdown + auto re-quote, send review/confirm with the **mandatory separate red mainnet confirmation panel**, bill-link parsing, receipts with recheck.
- `app/(tabs)/` — 5 tabs: Balance (wallet + balances + SOL price card), Send (pay-from-link + manual send + confirm + mainnet panel + result), Receive (Solana Pay QR), Merchant (Rupiah bill + rate lock + QR), History (receipts + on-chain history). Header (`components/konekta/header.tsx`) carries the brand, network filter, network pill, and the mainnet warning box.
- `constants/app-config.ts` — app name "Konekta", identity URI, clusters devnet/testnet/**mainnet** (added).
- `app.json` — name `Konekta`, slug `konekta-mobile`, android package `app.konekta.mobile`, K-logo icon/adaptive icon (from the web app's `icon-512.png`).
- `app/_layout.tsx` — auth gate removed (Konekta has a read-only mode; no sign-in screen); Plus Jakarta Sans font loaded. Template demo screens (account/demo/settings, sign-in) and their unused components deleted — the repo contains only the template's provider/cluster plumbing plus Konekta code.
- `.github/workflows/build-apk.yml` — build job (Node 20, JDK 17, `npm ci`, `tsc --noEmit`, `npm test`, `expo prebuild`, `gradlew :app:assembleDebug`, APK artifact) + best-effort emulator job (API 34 emulator, Fake Wallet install, APK install, Maestro flows, `adb screenrecord` demo video, artifacts). The emulator job is `continue-on-error: true` — the APK is the deliverable.
- `.maestro/01-balance.yaml`, `.maestro/02-tabs.yaml` — tab tour with screenshots.
- `README.md` (+ `.env.example` documenting that no env vars / no key exist), `docs/screenshots/` placeholders.

## Verification (local, 6 Dec 2026)

- `npx tsc --noEmit` — **clean, 0 errors**.
- `npm test` — **36/36 pass** (`tsx --test`, node:test): networks, base58, amounts, Solana Pay URLs, Rupiah conversion (verified values: Rp200.000 @ Rp18.376,11 → 10.883696 USDC; Rp1.000.000 @ Rp1.044.905 → 0.957024801 SOL), quote lock, bill links, receipts, display, tx summaries, CoinGecko parsing/retries/formatters.
- `npx expo prebuild --platform android` — **succeeds**; `android/` generated, namespace `app.konekta.mobile`, K-logo launcher icons.
- `npx expo export --platform android` — **succeeds**; Android bundle 7.9 MB (Metro resolves all imports, incl. `react-native-qrcode-svg` and `expo-clipboard`).

## Local Android SDK — attempted, NOT usable (documented honestly)

The VM had no Java/Gradle/Android SDK. An install was attempted: Temurin JDK 17 downloaded and works (`~/jdk17`, 17.0.21.1), cmdline-tools extracted to `~/android-sdk/cmdline-tools/latest` (permissions fixed), but `sdkmanager` cannot download packages: it crashes with `java.util.NoSuchElementException` at `HttpURLConnection.doTunneling` — the VM's egress proxy requires authentication that Java's HTTP stack cannot negotiate (same egress-proxy limitation the web app's headless Chromium hit). Per the task instruction, no more hours were burned on it. **Local Gradle build is not possible on this VM; the GitHub Actions workflow is the only APK path** (ubuntu runners have JDK 17 + Android SDK preinstalled).

## What CI must verify (not verifiable locally)

1. The `build` job: `npm ci` → `tsc` → tests → prebuild → `gradlew :app:assembleDebug` → APK artifact. (The Gradle compile itself has never run — the code is type-checked and Metro-bundled, but a Gradle-only failure, e.g. a dependency version conflict, is possible.)
2. The `emulator` job: emulator boots, Fake Wallet installs (`npx solana-mobile@latest device install fakewallet` — CLI syntax from Solana Mobile docs, not run here), APK installs, Maestro flows pass, screenshots + demo video are captured.
3. The MWA connect flow with Fake Wallet (authorize → accounts) on the emulator — the code path is the template's standard `useMobileWallet().connect()`, but it has not been exercised end-to-end anywhere yet.
4. Screenshots in `README.md` are placeholders until the emulator job uploads real ones — replace `docs/screenshots/*.png` with the CI captures.

## Honest limits

- No real device, no Seeker phone; no real transaction was sent during this build (mock only).
- Mainnet send is never tested with real funds — the red confirmation panel must stay mandatory.
- The demo video does not exist yet (CI records it); the 3-minute limit is enforced by `screenrecord --time-limit 170`.
- Secret sweep (6 Dec 2026): no API key, private key, seed phrase, or credential in the repo — grep for `api_key|apikey|secret|private_key|seed|password|token=` across source (excluding `node_modules`) returns only the word "token" in Solana Pay / token-account code and the `.env.example` comment that says DO NOT SET a key. The only key-like strings are the public USDC mints and public RPC URLs (not secrets).
