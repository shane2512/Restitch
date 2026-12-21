# Restitch | Build phases

Do these in order. A phase is done when its exit test passes, not when its UI exists. Keep README status and evidence current. No timebox or submission deadline is assumed.

## Phase 0: Prove the integration (R2, R3, R4, R5, R7)
Inspect workspace and installed tools. Pick a small web + Solana program stack supported by current official docs, pin compatible versions, and add an env template with no secrets. Test one devnet account lifecycle: creation, delegation, signed ER update, commit/undelegate, and base-layer read. Confirm reliable authoritative timing for the two-second hold; prove a minimal custody transfer/claim pattern. Record commands, versions, account IDs and observed failures. **Exit:** reproducible ER-to-base proof and a documented, viable clock and claim design; if externally blocked, mark it explicitly and keep any emulator isolated and labeled.

## Phase 1: Landing, orientation and room setup (R1, R6)
Create the standalone landing, optional Practice, and lobby routes; build one licensed artwork. Implement real room creation/join, role reservation, copy-link, readiness, and refresh recovery using canonical state. Document wallet choices and devnet funding. **Exit:** two separate wallet sessions can join through the same invite, ready up, and recover after refresh; third wallet and duplicate-wallet seat attempts are rejected.

## Phase 2: Play and completion (R2, R3, R6)
Build the game route with one control per role. Subscribe to the same ER state from both clients. Implement reliable ordered/coalesced updates, quantized tolerance checks, both-role participation, authoritative hold and irreversible completion. Keep clock feedback readable without color. **Exit:** two real clients see each other move, neither can finish alone or write the other axis, leaving tolerance resets progress, and a valid aligned hold finishes. Rejoin restores the latest accepted pose.

## Phase 3: Settlement and editions (R4, R5, R6)
Implement the results route, resumable settlement and readiness derived from base-layer state. Provision both editions without per-room operator action. Implement per-wallet atomic claim, pending confirmation, retry reconciliation and explorer links. **Exit:** premature, wrong-wallet and repeat claims fail; correct claims each transfer exactly one distinct edition. Check actual owner balances and demonstrate transfer separately. If the ER says completed but base state has not caught up, results remains pending.

## Phase 4: Public usability and release verification (R1–R7)
Deploy the app to HTTPS, finish desktop/mobile and keyboard checks, review responsive safe areas and wallet opening/return behavior. Test with two unaffiliated users on separate networks, no local services, and at least one mobile device; observe onboarding and record issues. Exercise RPC failure and recovery, concurrent independent rooms, and refresh during settlement and after a claim. Make direct links publicly accessible. **Exit:** one reproducible clean two-device run from landing to both claims, actual devnet/ER evidence, a deployment guide, and a short demo. If fees, availability, wallet support or metadata are still limited, state exactly what worked and what didn’t. Do not treat the practice route as proof.
