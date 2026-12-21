# Restitch | Product requirements

**Promise:** Two people restore one fractured artwork together. One moves the fragment; the other rotates it. They must keep the seam aligned for two seconds. After the result is committed to Solana, each can claim one distinct, transferable devnet edition.

## Product decisions
- The first release contains one polished artwork and one puzzle mechanic, but supports independent, concurrent private rooms for many pairs. Original or redistributable art only; document attribution.
- Public HTTPS website, no invite waitlist, account registration, paid API, or user-held API keys. Share one link with a friend; no same-device, LAN, region or local-install requirement in the product. External wallet/RPC availability remains a dependency. Give a supported mobile signing route and keyboard/tap controls.
- Solana devnet only. Devnet assets have no promised value. A wallet and test SOL may be needed for the live mode; disclose this before joining, offer official test-funding instructions, and keep a no-wallet Practice mode accessible. Practice is not live multiplayer and never awards assets.
- Use MagicBlock Ephemeral Rollups (ER) for actual shared puzzle state and moves; use confirmed Solana base-layer room state to authorize claims. A website, local simulator, or database cannot award completion.

## Requirements and acceptance criteria

| ID | Requirement | Acceptance |
|---|---|---|
| R1 | Public landing, onboarding and invitations | A visitor understands the split controls, network, and prerequisites. Player A creates a room; Player B on a different network opens the shared link and joins. The lobby shows both roles and readiness. Invalid/full rooms explain what to do. |
| R2 | Authority-separated play | Two distinct wallets, stable player slots, no transfers of control. Position can update only translation and Angle only rotation. Both clients see accepted state changes. An unauthorized wallet and a wrong-role update fail even outside the UI. |
| R3 | Cooperative completion | Both players submit a valid move in their own role for the round before completion can start. Use quantized position and angle, configured tolerances and an authoritative clock; reset the hold on any accepted departure from tolerance. Enforce the full two seconds before completion; completion is terminal. |
| R4 | Proven handoff | Completed ER state is committed and brought back to base-layer execution as the SDK requires. Both clients distinguish live completion, settlement in progress, and verified readiness. Neither can claim early, including by direct program call. |
| R5 | Two one-time editions | Role 1 is #01/02 and role 2 is #02/02 per room. Only the registered wallet for a role can claim its asset. Persistent per-slot claim status and transfer occur atomically. Retry/replay cannot create or deliver a second edition. Show explorer evidence and actual ownership. |
| R6 | Recovery and inclusive controls | Reopening an invite/result after refresh or a brief disconnect recovers role and confirmed state; unknown transactions reconcile before retry. Support buttons, keyboard and touch, text status and reduced motion. Handle wrong network, no test funds, unavailable RPC, rejected signature and wallet change without losing the room link. |
| R7 | Public operations and proof | Deployed URL works on desktop and mobile via HTTPS; a fresh pair can complete the route without an operator. Document setup, compatible versions, env vars, test SOL and mobile flow. Provide test results, program ID and explorer evidence; disclose incomplete features and service limitations. |

## Model and trust
Room holds a unique ID, artwork ID, two wallets, readiness, initial/current pose, each role’s moved flag, hold-start timestamp, round status and both claim flags. Validate numeric bounds, angle wrapping, status transitions and authorization in program logic. Base initializes/join/readiness; delegate once roster is ready. Accept bounded and coalesced role updates on ER; use a validated finalize instruction, then commit/undelegate; base-only claim reads the committed canonical room. Prefer documented short-lived, per-role game sessions if verified; bind them to room, role, expiry and limited move privileges, and never use them for claims. Otherwise validate a supported wallet-signed, discrete-move flow; do not call it smooth until tested.

For collectibles, first prove a supported atomic claim architecture. A practical target is two distinct fixed-supply, zero-decimal SPL mints, each one unit with no residual mint or freeze authority, held in program-controlled custody and bound immutably to a room and slot before start. Set metadata with artwork, edition number and room ID. Room creation must automatically provision/fund both editions, or use another verified program-controlled method with equivalent checks. No manual per-user minting, arbitrary mint injection, pre-completion custody release, or trusted browser completion flag. If wallets don’t render metadata, the results page still shows the official mint and user ownership; call them devnet editions, not a broader standard you haven’t verified. Surface test fees and funding dependencies.

## Not in this release
More levels, rankings, trading UI, social feeds, prizes, mainnet, proximity matchmaking, multiplayer beyond two roles, and token value claims.

## Reference and evidence
[MagicBlock developer docs](https://docs.magicblock.gg/) · [Solana token minting](https://solana.com/developers/docs/tokens/basics/mint-tokens) · [Solana token metadata](https://solana.com/developers/docs/tokens/metaplex). Confirm actual ER API, lifecycle and clock behavior before locking an implementation. No fake integrations, latency claims, links or screenshots.
