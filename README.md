# Restitch

Two players restore **Tideline**. Move controls translation, Rotate controls angle, and both must participate before the hold begins. After MagicBlock settles the completed room to Solana devnet, each seat can claim a different transferable edition.

## Run locally

```sh
npm ci
npm run dev
npm test
cargo test --locked --lib
npx playwright install chromium
npx playwright test
npm run build
```

On Windows with Microsoft Edge installed, set `PLAYWRIGHT_CHANNEL=msedge` to use it instead of downloading Chromium. The browser suite uses the default unconfigured devnet mode. It covers isolated desktop and mobile-viewport sessions, invite recovery, keyboard and tap controls, offline interaction after Practice loads, and fail-closed live routes. Playwright's viewport does not test mobile wallet signing.

Without `VITE_PROGRAM_ID`, Landing and Practice work and the live routes explain their deployment dependency. The application has no mock rooms, simulated settlement or simulated claims. Tideline is an original procedural artwork created for this workspace and may be reused with this project.

### Localhost metadata preview

```sh
VITE_SITE_URL=http://localhost:4173 npm run build -- --mode local-demo --outDir dist/local-demo
VITE_SITE_URL=http://localhost:4173 npx vite preview --mode local-demo --outDir dist/local-demo --host localhost --port 4173 --strictPort
```

The preview serves `/edition.json` and `/tideline.jpg` on loopback. To use a deployed devnet program from the preview, set `VITE_PROGRAM_ID` when building. Set the permanent metadata URI only when a reachable HTTPS site has been approved.

## Configure live devnet

Copy `.env.example` to `.env`. The frontend variables are public.

| Variable | Purpose |
| --- | --- |
| `VITE_PROGRAM_ID` | Confirmed Restitch devnet program address. Reserved address is `6LeuwacNZGE3EKxWwKJ6dCCDX2TnaCVY3Z2ag2Wccqfv`. |
| `VITE_SESSION_PROGRAM_ID` | Opt-in: set to exactly `VITE_PROGRAM_ID` only after that devnet program has the session instructions. |
| `VITE_BASE_RPC` | Browser-accessible Solana devnet RPC with WebSocket support. Default is the official endpoint. |
| `VITE_ER_RPC` | Browser-accessible MagicBlock US devnet RPC and WebSocket. Its validator identity is pinned in the program. |
| `VITE_SITE_URL` | Approved public HTTPS origin. The frontend build uses it to emit `edition.json`. |
| `RESTITCH_METADATA_URI` | Compile-time Rust environment variable. Set it to the same public origin followed by `/edition.json` for immutable metadata with the room and edition encoded in the URI fragment. |

Solflare can connect for room setup. An opt-in session path supports movement, finalization and settlement after both lobby players authorize. Session keys stay in memory; a player can authorize a new session after a reload or expiry. The new recovery, finalization and settlement paths have not been verified with real Solflare wallets and the ER. Do not enable them on the existing deployed program until its session instructions are deployed and verified. Select Phantom or Solflare and use its desktop extension or open the exact invite in its mobile browser using the footer link. Enable Solana devnet in your wallet settings and fund each player's public address at the official faucet. The room creator funds account rent, both edition mints, custody accounts and metadata. Each player covers their own approvals and claim ATA rent where applicable. All funds and editions are devnet-only. Public RPC availability and wallet rendering require verification at release. [Phantom Solana integration](https://docs.phantom.com/solana/integrating-phantom) Â· [Solana faucet](https://faucet.solana.com/)

## Deployment review

Public deployment requires approval. No deploy or push is part of the build/test scripts.

1. Confirm the public HTTPS origin, deploy approval and dedicated devnet fee-payer funding. Use [Agave 3.1.9](https://github.com/anza-xyz/agave/releases/tag/v3.1.9) with platform-tools v1.52. Build for SBF v0 with `cargo build-sbf --arch v0 -- --locked` after setting `RESTITCH_METADATA_URI`. On this Windows host, the downloaded tools can be used with `--skip-tools-install` from an x64 Developer Command Prompt after enabling the Windows SDK and the Desktop development with C++ workload. A Linux Agave environment can also build the ELF. [Microsoft Build Tools](https://learn.microsoft.com/en-us/cpp/overview/acquire-msvc)
2. Verify the program keypair public address with `solana-keygen pubkey <program-keypair>`, check test SOL with `solana balance <fee-payer-public-key> --url devnet`, and confirm the compiled ELF path is `target/deploy/restitch.so`. The dedicated local Windows program keypair is stored outside the repo under `%LOCALAPPDATA%/Restitch/devnet-program.json`.
3. After approval, deploy using `solana program deploy target/deploy/restitch.so --url devnet --keypair <devnet-fee-payer-keypair> --program-id <program-keypair>`. Verify using `solana program show 6LeuwacNZGE3EKxWwKJ6dCCDX2TnaCVY3Z2ag2Wccqfv --url devnet`. [Solana deploy guide](https://solana.com/developers/docs/programs/deploying)
4. Set the public frontend variables and run `npm run build`. Upload `dist/` to the approved static HTTPS host. Configure SPA fallback to `/index.html` for `/practice` and `/room/*`. Serve existing assets and `edition.json` directly. Check both RPCs from the deployed origin. The host needs no backend credentials.
5. Run the proof with the program ID and `RESTITCH_TEST_A`, `RESTITCH_TEST_B` and `RESTITCH_TEST_C` set to three funded disposable devnet keypair file paths outside the repository. Run `node scripts/devnet-proof.mjs --devnet-only`. Keep only its public addresses and signatures as evidence. Independently verify retry after an interrupted settlement request and after a claim confirmation timeout by reopening the room and checking canonical state.
6. Run the human smoke test with two unfamiliar players on separate networks and an actual iOS or Android phone. Create and share the invite. Join using the phone's Phantom browser, ready both seats, start, align together and confirm the hold. Settle from Results, claim both editions and check the two mint and wallet links. Reopen each screen directly, refresh during settlement and after a claim, and record the program address, room, commit, claim transactions, mint addresses and ownership.
7. Exercise the direct authorization cases from the proof script alongside browser rejection, insufficient test SOL, network interruption, wallet change and reconnect. Keep the release gate open until the funded script and public human smoke both pass and runtime dependency findings are reviewed.

See [build log](docs/build-log.md) for phase commits and R1â€“R7 evidence.
