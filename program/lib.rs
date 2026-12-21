use anchor_lang::prelude::*;

declare_id!("6LeuwacNZGE3EKxWwKJ6dCCDX2TnaCVY3Z2ag2Wccqfv");

#[program]
pub mod restitch {
    use super::*;

    pub fn create(ctx: Context<Create>, nonce: [u8; 16]) -> Result<()> {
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
        });
        Ok(())
    }

    pub fn join(ctx: Context<RoomAction>) -> Result<()> {
        let room = &mut ctx.accounts.room;
        require_eq!(room.status, Room::LOBBY, RestitchError::WrongStage);
        require!(!room.players.contains(&ctx.accounts.payer.key()), RestitchError::AlreadyJoined);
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
}

#[derive(Accounts)]
#[instruction(nonce: [u8; 16])]
pub struct Create<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(init, payer = payer, space = 8 + Room::INIT_SPACE, seeds = [b"room", &nonce], bump)]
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
}

impl Room {
    const LOBBY: u8 = 0;
    const LIVE: u8 = 1;
    const COMPLETE: u8 = 2;

    fn seat(&self, wallet: Pubkey) -> Result<usize> {
        self.players.iter().position(|key| *key == wallet)
            .ok_or_else(|| error!(RestitchError::WrongWallet))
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
}
