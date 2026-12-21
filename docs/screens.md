# Restitch | Screen specification

Separate routes by job. Design: artwork first, calm neutral canvas, one prominent action per state. Color is supplementary. Keyboard focus is visible; touch controls are labeled; use text for connection and transaction statuses. Preserve deep links across refresh and wallet redirects. Use short, readable errors with an action to recover.

## 1. Landing — /
**Purpose:** Show the experience and start or join without dropping a user into the game.
**Components:** wordmark, restored artwork preview, headline “Restore one artwork together,” short three-step guide, role cards (Move / Rotate), Create a room primary CTA, Join by invite field, Try controls CTA, visible Devnet note, requirements/help link.
**Functions:** validate link/room ID format and navigate to its lobby; start wallet onboarding on Create, then create once after signing and route to lobby; direct walletless users to Practice. Explain fee and device needs before signing. Preview is decorative, not a live board.
**States:** signed out, connecting, wrong network, insufficient test SOL, creation pending/failed, invalid invite.

## 2. Lobby — /room/:id
**Purpose:** Get two distinct people, roles and readiness settled.
**Components:** room code and copy button; two role cards and wallet labels; instructions strip; wallet/network status; Ready action; join/start progress; home link.
**Functions:** join only a free role; restore existing role for same wallet; make both send readiness; launch Game when canonical state is live. Clarify wait states. When full, offer create another room; an unregistered wallet cannot act as the other player.
**States:** loading/not found, waiting for partner, connecting, already joined, room full, wrong wallet/network, readying, starting, delegated/live.

## 3. Game — /room/:id/play
**Purpose:** Focus on the shared restoration mechanic.
**Components:** two-layer artwork canvas with visible seam guides, player role label, movement arrows or rotation controls only for the assigned role, partner presence indicator, textual alignment signal, two-second hold indicator, reconnect strip, controls help.
**Functions:** keyboard arrows/on-screen buttons move or rotate within role; coalesce inputs; render authoritative shared pose; show provisional input separately if used. Display hold based on accepted state; request authorized finalize via supported flow; route to Results after completion. Refresh restores state and does not reset the authoritative timer.
**States:** missing role, waiting on live state, playing, aligned/holding, alignment lost, reconnecting, session authorization expired, completed. No claims or mint controls here.

## 4. Results — /room/:id/result
**Purpose:** Verify completion and let each player claim their own edition.
**Components:** restored artwork, status timeline (Restored → Settling → Ready), numbered edition cards, own Claim button, copyable mint/wallet/transaction links, recovery text and Play again CTA.
**Functions:** check base-layer settlement before enabling claims, show each seat’s actual claim state, request claim signature, verify confirmation and ownership, reconcile timeout by chain read, refresh safely, allow anyone with link to view non-sensitive public evidence; only registered wallets can claim. Play again opens new lobby, not a reset.
**States:** incomplete, settlement pending/failed/retryable, ready, signature rejected, confirmation pending, claimed, wrong wallet, network unavailable.

## 5. Practice — /practice
**Purpose:** Teach both controls with no wallet or network requirement for the mechanic.
**Components:** practice-only banner, same sample artwork, both sets of controls, instructions, reset control, Back to live play.
**Functions:** local manipulation and alignment feedback only; never creates or updates rooms and never issues an edition.
**States:** ready, aligned, reset.
