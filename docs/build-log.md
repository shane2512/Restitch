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

Use PDA-bound fixed-supply, zero-decimal SPL mints and program custody ATAs. Use [Metaplex metadata](https://solana.com/developers/docs/tokens/metaplex) and a [checked token transfer CPI](https://solana.com/developers/cookbook/games/interact-with-tokens). Provision during Create, revoke mint authority, and update the per-seat claim flag in the same instruction as the custody transfer. Phantom desktop and the [Phantom in-app browser](https://docs.phantom.com/solana/integrating-phantom) are the chosen signing surfaces. Real device and custom ER submission testing remain open.
