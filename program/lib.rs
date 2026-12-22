use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::{commit, delegate, ephemeral};
use ephemeral_rollups_sdk::cpi::DelegateConfig;
use ephemeral_rollups_sdk::ephem::MagicIntentBundleBuilder;
mod editions;
mod session;
use session::*;
#[cfg(test)]
mod rules_tests;
use editions::*;

const VALIDATOR: Pubkey = pubkey!("MUS3hc9TCw4cGC12vHNoYcCGzJG1txjgQLZWVoeNHNd");

declare_id!("6LeuwacNZGE3EKxWwKJ6dCCDX2TnaCVY3Z2ag2Wccqfv");

#[ephemeral]
#[program]
pub mod restitch {
    use super::*;

    pub fn create(ctx: Context<Create>, nonce: [u8; 16]) -> Result<()> {
        create_artwork(ctx, nonce, 0)
    }

    pub fn create_artwork(ctx: Context<Create>, nonce: [u8; 16], artwork: u8) -> Result<()> {
        require!(usize::from(artwork) < TITLES.len(), RestitchError::Bounds);
        // Keep the legacy Room layout, including its variable-length hold, intact.
        ctx.accounts.room.to_account_info().try_borrow_mut_data()?[ART_OFFSET] = artwork;
        ctx.accounts.room.set_inner(Room {
            nonce,
            players: [ctx.accounts.payer.key(), Pubkey::default()],
            ready: [false; 2],
            x: 6,
            y: -4,
            angle: 330,
            moved: [false; 2],
            hold_start: None,
            status: Room::LOBBY,
            revision: [0; 2],
            claimed: [false; 2],
            provisioned: [false; 2],
        });
        Ok(())
    }

    pub fn join(ctx: Context<RoomAction>) -> Result<()> {
        let room = &mut ctx.accounts.room;
        require_eq!(room.status, Room::LOBBY, RestitchError::WrongStage);
        require!(
            !room.players.contains(&ctx.accounts.payer.key()),
            RestitchError::AlreadyJoined
        );
        require_keys_eq!(room.players[1], Pubkey::default(), RestitchError::Full);
        room.players[1] = ctx.accounts.payer.key();
        Ok(())
    }

    pub fn ready(ctx: Context<RoomAction>) -> Result<()> {
        let room = &mut ctx.accounts.room;
        require_eq!(room.status, Room::LOBBY, RestitchError::WrongStage);
        let seat = room.seat(ctx.accounts.payer.key())?;
        room.ready[seat] = true;
        Ok(())
    }
    pub fn start(ctx: Context<Start>, nonce: [u8; 16]) -> Result<()> {
        let info = &ctx.accounts.room;
        let mut room = Room::try_deserialize(&mut &info.try_borrow_data()?[..])?;
        room.seat(ctx.accounts.payer.key())?;
        require!(room.ready == [true, true], RestitchError::NotReady);
        require!(
            room.provisioned == [true, true],
            RestitchError::EditionsMissing
        );
        require_eq!(room.status, Room::LOBBY, RestitchError::WrongStage);
        room.status = Room::LIVE;
        room.try_serialize(&mut &mut info.try_borrow_mut_data()?[..])?;
        ctx.accounts.delegate_room(
            &ctx.accounts.payer,
            &[b"room", &nonce],
            DelegateConfig {
                validator: Some(VALIDATOR),
                ..Default::default()
            },
        )?;
        Ok(())
    }

    pub fn translate(ctx: Context<Play>, x: i16, y: i16, revision: u32) -> Result<()> {
        ctx.accounts.room.apply(
            ctx.accounts.payer.key(),
            Move::Translate(x, y),
            revision,
            Clock::get()?.unix_timestamp,
        )
    }

    pub fn rotate(ctx: Context<Play>, angle: u16, revision: u32) -> Result<()> {
        ctx.accounts.room.apply(
            ctx.accounts.payer.key(),
            Move::Rotate(angle),
            revision,
            Clock::get()?.unix_timestamp,
        )
    }

    pub fn authorize_move_session(ctx: Context<AuthorizeMoveSession>) -> Result<()> {
        session::authorize(ctx)
    }

    pub fn session_translate(ctx: Context<SessionPlay>, x: i16, y: i16, revision: u32) -> Result<()> {
        session::apply(ctx, Move::Translate(x, y), revision, 0)
    }

    pub fn session_rotate(ctx: Context<SessionPlay>, angle: u16, revision: u32) -> Result<()> {
        session::apply(ctx, Move::Rotate(angle), revision, 1)
    }

    pub fn session_finalize(ctx: Context<SessionPlay>) -> Result<()> {
        session::finish(ctx)
    }

    pub fn session_settle(ctx: Context<SessionSettle>) -> Result<()> {
        session::settle(ctx)
    }

    pub fn finalize(ctx: Context<Play>) -> Result<()> {
        ctx.accounts
            .room
            .finish(ctx.accounts.payer.key(), Clock::get()?.unix_timestamp)
    }

    pub fn settle(ctx: Context<Settle>) -> Result<()> {
        let a = ctx.accounts;
        a.room.seat(a.payer.key())?;
        require_eq!(a.room.status, Room::COMPLETE, RestitchError::Unsettled);
        MagicIntentBundleBuilder::new(
            a.payer.to_account_info(),
            a.magic_context.to_account_info(),
            a.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[a.room.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }

    pub fn provision(ctx: Context<Provision>, slot: u8) -> Result<()> {
        editions::provision(ctx, slot)
    }

    pub fn claim(ctx: Context<Claim>, slot: u8) -> Result<()> {
        editions::claim(ctx, slot)
    }
}

#[commit]
#[derive(Accounts)]
pub struct Settle<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut, seeds = [b"room", &room.nonce], bump)]
    pub room: Account<'info, Room>,
}

#[delegate]
#[derive(Accounts)]
#[instruction(nonce: [u8; 16])]
pub struct Start<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: PDA, program owner and room data are validated before delegating.
    #[account(mut, del, seeds = [b"room", nonce.as_ref()], bump, owner = crate::ID)]
    pub room: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct Play<'info> {
    pub payer: Signer<'info>,
    #[account(mut, seeds = [b"room", &room.nonce], bump)]
    pub room: Account<'info, Room>,
    pub magic_program: Program<'info, MagicProgram>,
}

const ART_OFFSET: usize = 8 + Room::INIT_SPACE;
const TITLES: &[&str] = &include!("../src/artworks.json");

#[derive(Accounts)]
#[instruction(nonce: [u8; 16])]
pub struct Create<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(init, payer = payer, space = ART_OFFSET + 1, seeds = [b"room", nonce.as_ref()], bump)]
    pub room: Account<'info, Room>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RoomAction<'info> {
    pub payer: Signer<'info>,
    #[account(mut, seeds = [b"room", &room.nonce], bump)]
    pub room: Account<'info, Room>,
}

#[account]
#[derive(InitSpace)]
pub struct Room {
    pub nonce: [u8; 16],
    pub players: [Pubkey; 2],
    pub ready: [bool; 2],
    pub x: i16,
    pub y: i16,
    pub angle: u16,
    pub moved: [bool; 2],
    pub hold_start: Option<i64>,
    pub status: u8,
    pub revision: [u32; 2],
    pub claimed: [bool; 2],
    pub provisioned: [bool; 2],
}

impl Room {
    const LOBBY: u8 = 0;
    const LIVE: u8 = 1;
    const COMPLETE: u8 = 2;

    fn seat(&self, wallet: Pubkey) -> Result<usize> {
        self.players
            .iter()
            .position(|key| *key == wallet)
            .ok_or_else(|| error!(RestitchError::WrongWallet))
    }
}

enum Move {
    Translate(i16, i16),
    Rotate(u16),
}

impl Room {
    fn apply(&mut self, wallet: Pubkey, action: Move, revision: u32, now: i64) -> Result<()> {
        require_eq!(self.status, Self::LIVE, RestitchError::WrongStage);
        let seat = self.seat(wallet)?;
        require_eq!(revision, self.revision[seat], RestitchError::StaleMove);
        let next = revision.checked_add(1).ok_or(RestitchError::StaleMove)?;
        match action {
            Move::Translate(x, y) => {
                require_eq!(seat, 0, RestitchError::WrongRole);
                require!(
                    (-24..=24).contains(&x) && (-24..=24).contains(&y),
                    RestitchError::Bounds
                );
                require!((x, y) != (self.x, self.y), RestitchError::NoMove);
                (self.x, self.y) = (x, y);
            }
            Move::Rotate(angle) => {
                require_eq!(seat, 1, RestitchError::WrongRole);
                require!(angle < 360, RestitchError::Bounds);
                require!(angle != self.angle, RestitchError::NoMove);
                self.angle = angle;
            }
        }
        self.revision[seat] = next;
        self.moved[seat] = true;
        if self.moved == [true, true]
            && (-1..=1).contains(&self.x)
            && (-1..=1).contains(&self.y)
            && (self.angle <= 3 || self.angle >= 357)
        {
            self.hold_start.get_or_insert(now);
        } else {
            self.hold_start = None;
        }
        Ok(())
    }

    fn finish(&mut self, wallet: Pubkey, now: i64) -> Result<()> {
        self.seat(wallet)?;
        require_eq!(self.status, Self::LIVE, RestitchError::WrongStage);
        // Whole-second timestamps can cross two tick boundaries in less than two seconds.
        require!(
            self.hold_start
                .is_some_and(|start| now.saturating_sub(start) >= 3),
            RestitchError::Hold
        );
        self.status = Self::COMPLETE;
        Ok(())
    }

    fn check_claim(&self, seat: usize, slot: usize) -> Result<()> {
        require_eq!(self.status, Self::COMPLETE, RestitchError::Unsettled);
        require_eq!(slot, seat, RestitchError::WrongRole);
        require!(self.provisioned[slot], RestitchError::EditionsMissing);
        require!(!self.claimed[slot], RestitchError::AlreadyClaimed);
        Ok(())
    }
}

#[error_code]
pub enum RestitchError {
    #[msg("This action is unavailable at the current stage.")]
    WrongStage,
    #[msg("This wallet already has a seat.")]
    AlreadyJoined,
    #[msg("This room already has two players.")]
    Full,
    #[msg("Use a wallet registered to this room.")]
    WrongWallet,
    #[msg("Both players must be ready.")]
    NotReady,
    #[msg("Use the controls assigned to your seat.")]
    WrongRole,
    #[msg("That move is outside the puzzle bounds.")]
    Bounds,
    #[msg("Change the pose before sending a move.")]
    NoMove,
    #[msg("The room changed. Review its current pose before sending again.")]
    StaleMove,
    #[msg("Both players must move and maintain alignment for two full seconds.")]
    Hold,
    #[msg("Both editions must be provisioned before play.")]
    EditionsMissing,
    #[msg("Wait for confirmed Solana settlement.")]
    Unsettled,
    #[msg("This seat has already claimed its edition.")]
    AlreadyClaimed,
    #[msg("The move session is invalid or expired.")]
    InvalidSession,
}
