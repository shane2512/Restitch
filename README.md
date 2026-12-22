# Restitch

**Restore one artwork together.** Restitch is a two-player puzzle on Solana devnet. One player moves a fragment, the other rotates it, and both work together to align the seam. Once the restoration is complete and settled, each player can claim a distinct transferable edition.

[Play Restitch](https://restitch-ten.vercel.app/) · [Watch the demo](https://youtu.be/q8DHdAIiMXk) · [View the program on devnet](https://explorer.solana.com/address/6LeuwacNZGE3EKxWwKJ6dCCDX2TnaCVY3Z2ag2Wccqfv?cluster=devnet)

## How to play

1. Open Restitch and choose one of 13 artworks.
2. Connect a Solflare wallet on Solana devnet, create a room and share its link.
3. Your partner opens the link on another device and joins with a different devnet wallet.
4. Both players ready up and authorize a room-scoped move session.
5. Move and rotate the fragment together. Both players must participate and keep the seam aligned for two seconds.
6. Confirm the restoration, settle the result and claim your respective editions from the Results page.

Each wallet needs devnet SOL for transaction fees and account rent. Session authorization funds a temporary signer with 0.005 devnet SOL. The session expires after 15 minutes. Use the Solflare in-app browser on mobile. If the wallet reports a network mismatch, stop and check the network before signing.

Use [Practice](https://restitch-ten.vercel.app/practice) to try the controls and artwork selection without a wallet. Practice is local and does not award editions.

## How it works

- **Shared gameplay** — Room state and player moves run on a MagicBlock Ephemeral Rollup. Each seat is authorized to control its assigned axis.
- **Sessions** — Solflare approves a room-scoped session on devnet. The temporary signer submits session actions during play. The program checks the room, seat, authority and expiration.
- **Settlement** — A completed room is committed back to Solana devnet before claims are available.
- **Editions** — Each room has two distinct, single-supply mints. Only the wallet registered to a seat can claim its edition. The Results page links to the mint and wallet so ownership can be checked.

The [signing report](docs/restitch-signing-report.md) records the integration investigation and devnet evidence. A [completed room](https://explorer.solana.com/address/4gagREFC3UVv59AFp5mxeX2N3m7jjwQL623JeWykpBgV?cluster=devnet) has two verified claims. Testing a newly selected artwork through live settlement and both claims remains an important release check.

## Run locally

Requirements include Node.js, npm, and Rust for program tests. Live play also needs a configured devnet program and funded devnet wallets.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Without a configured program, Practice remains available and live actions are disabled.

### Configuration

Copy `.env.example` to `.env.local` and set the values appropriate for your deployment. All `VITE_` values are included in the browser bundle and must be public.

| Variable | Purpose |
| --- | --- |
| `VITE_PROGRAM_ID` | Restitch devnet program address. |
| `VITE_SESSION_PROGRAM_ID` | Set to the program address when its session instructions are deployed. |
| `VITE_ARTWORK_PROGRAM_ID` | Set to the program address when artwork selection is deployed. |
| `VITE_BASE_RPC` | Solana devnet RPC endpoint. |
| `VITE_ER_RPC` | MagicBlock devnet ER endpoint. The validator is pinned in the program. |
| `VITE_SITE_URL` | Public HTTPS origin used to generate artwork metadata. |

The deployed devnet program is `6LeuwacNZGE3EKxWwKJ6dCCDX2TnaCVY3Z2ag2Wccqfv`. Do not place wallet keys, seed phrases or credentials in frontend configuration or source control.

## Test and build

```sh
npm test
npm run build
npx playwright install chromium
npx playwright test
cargo test --locked --lib
```

The browser suite includes isolated desktop and mobile viewport checks, along with configured room fixtures. Those fixtures do not replace testing with real wallets on separate devices. On Windows, `PLAYWRIGHT_CHANNEL=msedge` can select an installed Edge browser.

## Project structure

- `src/` — landing page, wallet integration, room, game, results and practice.
- `program/` — Solana program, session authorization and edition logic.
- `public/` — artwork and visual assets.
- `browser/` and `tests/` — browser and JavaScript tests.
- `scripts/` — devnet evidence and local-validator utilities.
- `docs/` — requirements, build log and integration reports.

The artworks and desk visuals were generated for this project. Keep the order of `src/artworks.json` stable because the program and frontend use the same artwork indices.

## Network and deployment

Restitch is a devnet project. Its editions and test SOL have no promised value. The program's metadata URI is set at build time with `RESTITCH_METADATA_URI`. The site build generates the corresponding edition JSON files from `VITE_SITE_URL`.

Deployment requires a devnet upgrade authority, sufficient test SOL and an HTTPS host serving the artwork and metadata. Check the program, RPC endpoints and metadata origin before deploying. Configure the host to serve the app for `/practice` and `/room/*`. See the [build log](docs/build-log.md) and [session completion review](docs/session-completion-review.md) for test evidence and remaining release checks.
