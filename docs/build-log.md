# Restitch build log

## Phase 0

Workspace began with the four existing documents and no Git metadata or application. Node 26.12.1, npm 11.11.0, Rust 1.99.1 and Git were installed. No Solana CLI, Anchor CLI, WSL distro or configured CLI wallet was found.

| Check | Evidence | Status |
| --- | --- | --- |
| R2/R4 endpoints | JSON-RPC POST `getVersion` on Solana devnet returned core 4.5.0 and US ER returned MagicBlock 2.1.3 / Solana core 4.2.2. Router returned -32601 for this method, so use direct connections. | Pass, read-only |
| R3 runtime clock | US ER `getAccountInfo` confirmed, base64, Clock sysvar. Slot/timestamp snapshots: 1382419580/1797859926, 1382419768/1797859928, 1382419932/1797859930. Decode signed little-endian i64 at offset 32. | Pass, read-only |
| R2–R5 live lifecycle | Requires deploying the Restitch program, then creation, delegation, ER-signed moves, settle/undelegate, Solana read and two claims. | Blocked on deployment approval and devnet fee funding |
| R7 public proof | Requires approved HTTPS hosting and independent participants. | Blocked |

Pinned program stack follows [MagicBlock's Anchor counter at 788f335](https://github.com/magicblock-labs/magicblock-examples/tree/788f335995f744d69cb31c773ce261b9649957a4/counter/anchor): Agave 3.1.9, Anchor 1.0.2, Rust SDK 0.16.2 and browser SDK 0.14.3 with web3.js 1.x. This is a reference compatibility set. Restitch build and chain checks are tracked separately below. [MagicBlock local setup and validator identities](https://docs.magicblock.gg/pages/get-started/how-integrate-your-program/local-setup) lists the US ER and its identity. Use base for roster, direct US ER for signed moves, the SDK commit-and-undelegate instruction for settlement, and confirmed base program ownership plus complete state for claims. [Solana deployment](https://solana.com/developers/docs/programs/deploying) and [faucet](https://faucet.solana.com/) document deployment and funding.

Measure the hold using the program's ER Clock. Use three integer timestamp ticks, because two ticks across whole-second boundaries can represent less than two elapsed seconds. RPC observations prove the sysvar is readable. A live interrupted and uninterrupted hold must still validate execution and wall-clock behavior.

The SDK's Magic program and context addresses were checked with `getMultipleAccountsInfo`. Both were absent on base devnet. On US ER the program was executable under the native loader, and its context had 5,242,880 bytes and was Magic-owned. The program uses those runtime properties to gate ER writes and reject ER claims.

Use PDA-bound fixed-supply, zero-decimal SPL mints and program custody ATAs. Use [Metaplex metadata](https://solana.com/developers/docs/tokens/metaplex) and a [checked token transfer CPI](https://solana.com/developers/cookbook/games/interact-with-tokens). Provision during Create, revoke mint authority, and update the per-seat claim flag in the same instruction as the custody transfer. Phantom desktop and the [Phantom in-app browser](https://docs.phantom.com/solana/integrating-phantom) are the chosen signing surfaces. Real device and custom ER submission testing remain open.

## Phases 1–4

Each row lists the local feature increments and the current exit status. The existing specs were left intact. Replay the Phase 0 read-only checks with `node scripts/devnet-proof.mjs --check-rpc`.

| Phase | Commits | Exit check |
| --- | --- | --- |
| 1 | `a5e7b22`, `99f290b`, `c6c8a6b` | Browser route and deep-link recovery pass. Live join, ready, duplicate seat and third wallet require devnet deployment. |
| 2 | `c7c7600`, `a370717`, `f07f393`, `0241935` | Host rule tests pass. Live two-client propagation, reconnect and wall-clock timing remain open. |
| 3 | `305978c`, `6693fda`, `0c61614` | Host claim rules and transaction envelope pass. Proof script reached its executable check and stopped. No on-chain claim, mint or settlement receipt recorded. |
| 4 | `4e2fa80`, `41ef1bc`, `fac295c`, `952eec5`, `2a9a9f1`, `8c05281`, `984f482` and this checkpoint | Production bundle and browser smoke pass. Public HTTPS, separate networks and actual mobile Phantom are open. |

| Requirement | Evidence | Status |
| --- | --- | --- |
| R1 | `PLAYWRIGHT_CHANNEL=msedge npx playwright test` using two isolated contexts, one iPhone 13 viewport. Landing, invalid invite, lobby and refresh. | Local pass. Public invite/join/ready blocked. |
| R2 | `cargo test --locked --lib` rejects third wallet, wrong role, out-of-range and stale moves in host rules. | Local pass. Direct transactions and two-client propagation blocked. |
| R3 | Host tests exercise both-role participation, premature finalize, interrupted hold, restart and terminal completion. Three read-only devnet ER Clock samples above. | Local/read-only pass. Timed transaction proof blocked. |
| R4 | Separate Game and Results routes with Results failing closed without program configuration. Devnet proof covers ER finalization, scheduled commit receipt and confirmed base ownership. | UI pass. Settlement and retry on chain blocked. |
| R5 | `npm test` tests single-transaction room/mint provisioning size and claim account order. Rust tests check per-seat eligibility and independent flags. Devnet script tests early, wrong-wallet and duplicate claims, supply, ownership and transfer. | Local pass. Actual custody transfer, claim concurrency and edition metadata blocked. |
| R6 | Playwright validates tap and keyboard interaction, alignment, reset, deep-link refresh and loaded Practice operating offline. Signing flow tracks outstanding signatures by wallet and checks base genesis before sending. | Local pass. Wallet rejection/change, RPC recovery and signing timeouts need live verification. |
| R7 | `npm run build` passed, including a build with a test HTTPS origin that generated the artwork manifest. `node scripts/devnet-proof.mjs --devnet-only` with the reserved address reached the undeployed-program assertion before inspecting keys. | Build passes. Program deployment, browser-to-devnet proof and public smoke blocked. |

Local reproduction commands ran 3 JS tests, 3 Rust tests and 3 Playwright tests. One browser run exposed a Buffer initialization error in the SDK import. The entry now initializes Buffer before loading the app, and the rerun passed.

The Agave 3.1.9 Windows CLI ran from the local release archive. Its default platform-tools install reported Windows error 1314. Downloading and unpacking the official v1.52 Windows package into a directory junction allowed `cargo build-sbf --skip-tools-install --arch v0 -- --locked` to start Rust compilation. It then failed with `linker link.exe not found`. Bundled LLD confirmed the Windows SDK import libraries and MSVC CRT are missing. SBF exit remains blocked before an ELF was produced. Native-host Rust tests use the installed GNU toolchain and pass. The reference pins require the upstream Anchor 1.0.2 transitive lock family. A fresh dependency resolution selected newer macros incompatible with Anchor 1.0.2. `Cargo.lock` preserves the compatible family.

The browser uses the verified MagicBlock IDs and PDA seed bytes. The official SDK remains in the reproducible proof and verifies the browser protocol constants in the transaction tests. This dropped the browser app chunk from 724 kB to 270 kB and removed the runtime high-severity findings from unused SDK dependencies. `npm audit --omit=dev` reports four moderate advisories in the remaining web3.js 1.x tree. Review those at the release gate. The mobile link follows the dedicated Browse reference. [Phantom Browse](https://docs.phantom.com/phantom-deeplinks/other-methods/browse) · [Custom RPC submission](https://docs.phantom.com/solana/sending-a-transaction)

### Resume checkpoint

The reserved program address is `6LeuwacNZGE3EKxWwKJ6dCCDX2TnaCVY3Z2ag2Wccqfv`. Three disposable local devnet keypairs are under `%LOCALAPPDATA%/Restitch`. Fund A for deployment, the rooms and its own proof fees. B and C cover their proof fees. Use public addresses only.

| Wallet | Address |
| --- | --- |
| A | `B5KBUBtZuHdTUJmhRmAi9fa533A785LKauGFPSWafRH9` |
| B | `6gbNWHvaPL8uQtCngZvYH3xmZmpUx6S3j4kQG8bUQt1W` |
| C | `8JemyKx4c7obhVLJ2Vkut5GJKAiMMQ6Y1CUd98n5raaA` |

All three balances were 0 SOL on devnet at the checkpoint. Resume from the SBF build using the Microsoft C++ Build Tools with the Windows SDK, or a Linux Agave build environment. After measuring the ELF rent, fund the dedicated wallets using the official faucet. Select the final HTTPS origin before compiling immutable metadata. After explicit devnet deploy approval, execute the live proof before public hosting. Public hosting remains a separate approval. Record transaction signatures and an actual two-device smoke before marking the release complete.

### WSL 2 build and test checkpoint

Ubuntu 26.04.1 was verified as WSL 2 from PowerShell. The Windows checkout resolved to `/mnt/d/restitch`. Its tracked worktree was clean at `4c1d663`. The Windows mount had permission and throughput problems during tool extraction and npm setup, so the active build checkout moved to `/home/shane/restitch-linux` on `main`. It has the same history and all four original untracked documents. Build caches, dependencies and browser binaries use an ext4 staging volume mounted at `/mnt/restitch-buildfs` and backed by an ignored image on D:. Neither checkout received wallet keys.

| Check | Result |
| --- | --- |
| `cargo build-sbf --arch v0 -- --locked` | Passed with Agave 3.1.9, platform-tools v1.52 and SBF Rust 1.89.0. The verified ELF is 443,496 bytes at `/mnt/restitch-buildfs/deploy/restitch.so`. The identical Windows artifact is `D:/restitch/target/restitch-wsl/artifacts/restitch.so`. |
| `cargo test --locked --lib` | 3 passed on Ubuntu. The existing native Anchor configuration warnings remain. |
| `npm test` and `npm run build` | 3 JavaScript tests passed and the frontend bundle built with Linux Node v26.12.1. |
| `npx playwright test` | 3 passed using Chrome Headless Shell build 1208 with the Ubuntu 24.04 fallback selected by `PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=ubuntu24.04-x64`. The pinned Playwright release does not have an Ubuntu 26.04 target. |
| `node scripts/devnet-proof.mjs --check-rpc` | Passed. Base Solana core 4.5.0 and MagicBlock US 2.1.3 returned, with the ER Clock advancing from 1797863282 to 1797863284. |

ELF SHA-256 is `b11cc00900a334cc3e82c26c843f5ac2c4e2a78100b4cde680f663e5b3798ede`. The verification build left `RESTITCH_METADATA_URI` unset because the public HTTPS origin is undecided. Rebuild and remeasure rent with the selected release origin before deployment.

Devnet returned 0.000422300 SOL for the Program account, 1.142447675 SOL for ProgramData, and 1.142427075 SOL for a staging buffer of this ELF size. The combined conservative reserve before fees is 2.285297050 test SOL. For the existing proof wallets, budget A **2.40 DEV SOL** for deployment, its room and proof fees, B **0.05 DEV SOL** for its independent room and proof fees, and C **0.005 DEV SOL** for the negative-path and transfer checks. All three wallets had zero balance at the read-only check. The program ID remains `6LeuwacNZGE3EKxWwKJ6dCCDX2TnaCVY3Z2ag2Wccqfv`, with no executable account on devnet.

The remaining checkpoint is to select the HTTPS origin, rebuild the release ELF and refresh its funding estimate, then obtain approval for devnet spending and deployment. The live MagicBlock lifecycle proof and public two-device tests remain gated.

### Localhost verification and approved devnet run

`local-demo` mode now serves the edition JSON at `http://localhost:4173/edition.json`. The manifest references `http://localhost:4173/tideline.jpg`. Production mode rejects that HTTP origin. A built preview served the manifest, artwork, and Results deep link. All 3 JavaScript, 3 Rust, and 3 browser tests passed. The read-only base and ER RPC checks also passed.

A loopback Solana test validator loaded the verification ELF and cloned the devnet Metaplex program. It exercised actual metadata provisioning and SPL custody, verified both distinct mints had a single unit and revoked authorities, and rejected a direct claim before readiness for claims. It also verified join and ready transactions. This was a base-validator smoke test. The live MagicBlock proof is tracked separately.

Devnet-only deployment and proof spending were explicitly approved. The CLI faucet returned a failed airdrop request. The agent faucet confirmed 0.1 devnet SOL for B (`5LhN3y2sf2hQU87MPo3Nt9ETDZhEYkEH9rFqQn5Yf5cZUvLshXScnMmJGYxPKWKa77pX4CnSh4JCTPetarP4y9sW`). B transferred 0.005 devnet SOL to C (`3aXgQaK8j71b5vnoyBhxBVbPvnXVb6H5TQaRVX8nzjpQsUzEAN58YS5FaqpiEnnkjgott8mqbtoHjga9422S2z53`). After user funding, confirmed balances were 5 SOL on A, 0.094995 SOL on B and 5.005 SOL on C, all on devnet.

The public RPC upload was throttled. Retrying with the Agave TPU client filled the same deployment buffer. Its on-chain ELF compared byte for byte with the local sBPF v0 verification ELF. The loader rejected finalization as invalid account data and the program account remained absent. Devnet activated SIMD-0500, so a new deployment requires sBPF v3 or newer. [Solana feature-gate announcement](https://solana.com/id/news/solana-changelog-december-3-2026) · [SIMD-0500](https://github.com/solana-foundation/solana-improvement-documents/blob/main/proposals/0500-disable-deployment-of-sbpf-v0-v1-v2.md)

### Devnet verification checkpoint

The sBPF v3 program compiled with platform-tools v1.56 and was deployed using Agave 4.5.0. Program ID `6LeuwacNZGE3EKxWwKJ6dCCDX2TnaCVY3Z2ag2Wccqfv`, deploy signature `3pUypytjD5dBwt6ZWCbpnXGYktALbwb8rG4dVgN1WcSP7uTNhezxsyqSYCBBi6H3pkVPmoaTU89zFRhbd3eqfWG4`.

Room `EwENpBvCBF42iRfzyjKskDLyPjjv9TCrH7yr8tyHk6dZ` delegated, accepted both role moves, rejected third wallet, wrong role, premature settlement, solo completion and interrupted hold, and finalized on ER. Settlement request `Fafig4uWFZPKh6M71NZsvL1vs68TQg8CKFDLdJw3yPUPDuMdLp3isMEkFsntLdCDgeCUF3ava5Ae6CaLryZs1GJ` returned the room to confirmed canonical base ownership with completed status. SDK 0.14.3 could not find a settlement signature in the receipt, so the proof stopped at that assertion. Two claims were then independently recovered from the canonical room. Claim 1 `2Boi2X7LApj9WbV9V8oYu4H2VREZqEUhSukBtaJ7pjqJtMEELpYYHwmAd5mZWM4a2SN79qxua5feEHdHfQNNg5n3`, mint `4usRGebPjme4gy351mQc4g8T1Nn5hffCnGdVymnfh1g`. Claim 2 `2Jhp3N9Bro5PFHiWw342rzQE6MAUEvNWivjEGyjxkj9GSGXQMtFMtm97CaM1xT5YMEVV64J2oMHuxfSxDeHVXYuu`, mint `9rY1XH8SF4NP9wdh9RHjRWgtVcXx8XxSMio4sEFdjoQs`. Both original wallet balances were verified at one. Concurrent duplicate claim, separate transfer and public mobile checks remain open. The verification program was built with empty metadata URI.

### Public metadata upgrade and devnet proof

The program was rebuilt for sBPF v3 with `RESTITCH_METADATA_URI=https://restitch-ten.vercel.app/edition.json` and upgraded on devnet. Upgrade transaction `332SGT18BaAYuhzTYAAsmmvUAkvpfGVZsDGNtXkpeYv1boYsZyQZDwFUqpr6y4ZpfKv4Er3PLNZ7gzdsB1ENH6iT`. The ELF SHA-256 was `dfd579507ce616748032a1a004e94fc73c933186a64d2908528bf8620a1da352`.

`node scripts/devnet-proof.mjs --devnet-only` passed against the upgraded program. Room `DGLe6w4Zq1r6SNkL9m9No8WVWJFFK4RNSF8mkBMTgGXq` and independent room `DPhSpCPiy1N12ijj5EiPAS1cVGyYrFQoDJBjLh1VLyxh` exercised role errors, premature finalize and settlement, interrupted hold, two concurrent duplicate claims, repeat claim and independent state. Claim signatures `4jucfJu1qMhbhx8gZzV5S1NwrHyde4u57153SyyACWsf6GT5zaMKyN3CtnSSeNUXVuUD6yFw4F8EUid7PovbzUt4` and `3q6tY8t8hzJyehFXw6rttd89UH2MYhzy8aRLKhMAGrF77Wr74hViMWyRyUekVXrsdX493MoZqBNuJBxRv1rU9VJk` were confirmed. Transfer signature `wSDsoVX3CBVztvxG9KAL5fcJc7yGzNTuKFnucHTdRCd2buba4tYfaCCgVXEYorBaqJDjXsNpwjSNgyRug3KJMiY` confirmed ownership moved to C.

The two on-chain metadata accounts contain the public manifest URL with the room and edition fragments. The SDK did not return a base settlement signature, so the proof relies on the confirmed canonical room as the readiness check. Previously issued verification editions retain their original empty URI. A real mobile wallet, separate-network participants and settlement retry remain open.

### Settlement retry and public browser check

The independent devnet room `DPhSpCPiy1N12ijj5EiPAS1cVGyYrFQoDJBjLh1VLyxh` was completed and two distinct settlement transactions were submitted concurrently. One request was accepted as `4LQNZskEUbmZXXXbW2pYDR25rk8242B21EWyLKS12iSXZz6drPMEJYzVo5zPypMc47EpiZXshkmq9gUBxDgNWG6S`, and the other was rejected during simulation. The room subsequently read as complete and canonically owned by the base program. This checks simultaneous retry, while a dropped or timed-out browser transaction still needs human wallet verification.

Chrome headless opened the deployed landing, used Practice, and loaded confirmed Results at desktop 1440px and iPhone 13 390px viewports. Both displayed the confirmed Solana state without JavaScript page errors. The actual mobile wallet, redirect behavior and two independent network participants remain open.

### Solflare wallet integration

The wallet selector supports Phantom and Solflare injected providers, retains the selected wallet across reloads, and offers each wallet's mobile-browser link. The chosen provider signs transactions through the existing reconciliation path. Local checks passed with 3 JavaScript tests and 4 Playwright tests, including a simulated Solflare provider and reload. The real Solflare mobile signing flow remains pending a physical-device test.

### Game move preview

The game now renders the selected player's unsent pose immediately while retaining the partner's latest accepted axis. The text identifies it as a preview and directs the player to send and sign. The accepted pose remains separately displayed. Four JavaScript tests, four existing browser tests and the production build passed.

### Regular-game Solflare sessions: local checkpoint

R1/R2: Lobby authorization and session-signed movement are integrated behind an exact-program opt-in; the separate two-player session proof succeeded, while real regular-game wallet integration remains untested. R3/R4: finalization and settlement remain blocked for Solflare; session scope remains move-only. R5: no new claim or ownership proof. R6: reload/session-loss recovery remains blocked. R7: default and session-enabled web builds pass; 9 JS, 5 Rust and the focused browser checks pass. No regular-site or program deployment. Details and proof signatures: `docs/restitch-signing-report.md`.

### Session completion and recovery candidate

R1/R2: Local integration and isolated two-role movement proof pass; refreshed-session recovery passes signed local-validator fixtures, with real Solflare recovery still open. R3/R4: Session finalization and settlement are implemented; hold, premature finalization and premature settlement pass local checks, while real ER settlement remains open. R5: Claims and ownership have not been exercised with this candidate. R6: Fresh wallet authorization after reload replaces key persistence; device recovery and ER propagation remain open. R7: 11 JavaScript, 7 Rust, 10 local-validator checks, 6 focused browser checks and 4 existing browser checks pass; default and isolated candidate builds pass. Production and the isolated candidate remain undeployed. See `docs/session-completion-review.md` and `docs/restitch-signing-report.md`.

### Existing devnet release updated

R1/R2: Existing devnet program upgraded and regular public landing/lobby smoke passed in isolated desktop and mobile-view contexts; ER recognizes the session instructions, but real regular-game wallet moves remain open. R3/R4: completion and settlement validated only by local tests and ER entrypoint simulation; real hold, finalization, settlement, and retry remain open. R5: production-site session-release claims and ownership remain open. R6: reauthorization after reload is implemented but unverified on a real device. R7: public site, metadata and artwork return successfully; separate-network wallet smoke is still required. Deployment signature and hashes are in `docs/restitch-signing-report.md`.

2026-12-22: Production room 4gagREFC3UVv59AFp5mxeX2N3m7jjwQL623JeWykpBgV: base devnet RPC confirms settled aligned room, both moved, both claimed, and one of each distinct mint held by the respective player. Both Claim transactions finalized without error. See docs/restitch-signing-report.md for signatures and remaining release checks.

### 2026-12-22 · Desk redesign and artwork selection · Local candidate

The landing, lobby, game, results, practice and isolated session proof pages now share the desk design. The desk sprites, cloud texture and 12 additional prints are original OpenAI image generations for Restitch, exported locally as WebP. The recording supplied the layout and motion reference. Tideline and its existing metadata path are unchanged. Keep the order of `src/artworks.json` stable because both the SBF program and the web client use those indices.

- **R1–R2, R6 pass locally.** `npx playwright test --workers=2` passed 14 tests across the default site and a configured build with simulated room RPCs. Two isolated clients saw Skywhale. The browser checks cover invitation navigation, session handling, controls and all 13 Practice prints. Manual browser screenshots at 320, 390, 768 and 1440 CSS pixels showed no page overflow.
- **R3–R5 pass locally.** `cargo test --locked --offline --lib` passed 8 tests including legacy room decoding and both metadata names and URIs for every artwork. With `RESTITCH_METADATA_URI=https://restitch-ten.vercel.app/edition.json`, `cargo-build-sbf --skip-tools-install --tools-version v1.56 --arch v3 --sbf-out-dir /mnt/restitch-buildfs/artwork-check -- --locked --offline` produced `restitch.so` with SHA-256 `d449c58ccdaa4835c779e6543d89e2e0a10b6489a6765c23cbc6be4b0a0bc729`. The local validator passed 13 checks including creation of both Skywhale mints in the same transaction. Both had supply one, no mint authority and distinct Metaplex names and URIs. The check does not exercise live settlement or new claims.
- **R7 pass locally.** `npm test` passed 12 tests. `VITE_SITE_URL=https://restitch-ten.vercel.app npm run build` passed. All 13 generated JSON files referenced the expected images present in the output.

Reproduce the local validator checks from the checkout with the verified Agave tools on PATH and an empty output directory for the metadata dump.

```sh
out=/mnt/restitch-buildfs/artwork-check
solana program dump -u https://api.devnet.solana.com metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s "$out/metadata.so"
RESTITCH_TEST_VALIDATOR=/mnt/restitch-buildfs/agave-4.5/solana-release/bin/solana-test-validator RESTITCH_TEST_ELF="$out/restitch.so" RESTITCH_TEST_TMP="$out" RESTITCH_TEST_METADATA_ELF="$out/metadata.so" node scripts/session-local-validator.mjs
```

**Release open.** No push or deployment. After approval, publish and verify the art and JSON files at the agreed HTTPS origin, upgrade the devnet program, then enable `VITE_ARTWORK_PROGRAM_ID` for that exact program and rebuild the site. Until then new prints are available in Practice and the live creation path defaults to Tideline. Verify a new non-Tideline room on separate devices through Solflare, ER movement, settlement, both claims and mint ownership before closing the release gate.

2026-12-22: Web deployment dpl_DJgAFRNNrmWEBiGrZBEWgB8FBNVq is live at https://restitch-ten.vercel.app with existing devnet program 6LeuwacNZGE3EKxWwKJ6dCCDX2TnaCVY3Z2ag2Wccqfv and Solflare session enabled. Public room route and Skywhale metadata returned HTTP 200. A 390px browser with a simulated Solflare provider connected successfully. No real wallet signature was performed. The artwork program upgrade remains pending because no default Solana signer was configured. Live room creation continues to use Tideline.

2026-12-22: Artwork-enabled devnet program upgrade confirmed with signature 3RMshorBUZPRd1nHJaHhm35v97bWgppGpmG9uP8syHVcxZPYJvQyHnuw8QnX3TfZt7wq2TG7YdWDwouzAv6VrKvx. Production deployment dpl_8MwM3SJNG8RcSbBnNWdQPrQKbsJu enables artwork selection. Public mobile-viewport browser confirmed 13 artwork choices and selected Skywhale preview. Matching metadata is publicly accessible. A real non-Tideline two-player room, session moves, settlement, claims and ownership remain to be verified.
