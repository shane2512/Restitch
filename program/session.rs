use crate::*;
use session_keys::SessionTokenV2;
use ephemeral_rollups_sdk::ephem::FoldableIntentBuilder;

#[account]
#[derive(InitSpace)]
pub struct MoveSession {
    pub room: Pubkey,
    pub authority: Pubkey,
    pub signer: Pubkey,
    pub seat: u8,
}

#[derive(Accounts)]
pub struct AuthorizeMoveSession<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    /// CHECK: Owner, room discriminator, PDA, stage and seat are checked in authorize.
    pub room: UncheckedAccount<'info>,
    pub session_signer: Signer<'info>,
    pub session_token: Account<'info, SessionTokenV2>,
    #[account(init, payer = authority, space = 8 + MoveSession::INIT_SPACE,
        seeds = [b"move_session", room.key().as_ref(), session_signer.key().as_ref()], bump)]
    pub scope: Account<'info, MoveSession>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SessionPlay<'info> {
    pub session_signer: Signer<'info>,
    #[account(mut, seeds = [b"room", &room.nonce], bump)]
    pub room: Account<'info, Room>,
    pub session_token: Account<'info, SessionTokenV2>,
    #[account(seeds = [b"move_session", room.key().as_ref(), session_signer.key().as_ref()], bump)]
    pub scope: Account<'info, MoveSession>,
}

#[commit]
#[derive(Accounts)]
pub struct SessionSettle<'info> {
    #[account(mut)]
    pub session_signer: Signer<'info>,
    #[account(mut, seeds = [b"room", &room.nonce], bump)]
    pub room: Account<'info, Room>,
    pub session_token: Account<'info, SessionTokenV2>,
    #[account(seeds = [b"move_session", room.key().as_ref(), session_signer.key().as_ref()], bump)]
    pub scope: Account<'info, MoveSession>,
}

fn validate_token(token: &Account<SessionTokenV2>, signer: Pubkey, authority: Pubkey, now: i64) -> Result<()> {
    let expected = Pubkey::find_program_address(
        &[b"session_token_v2", crate::ID.as_ref(), signer.as_ref(), authority.as_ref()], &session_keys::ID).0;
    require_keys_eq!(token.key(), expected, RestitchError::InvalidSession);
    validate_token_fields(token, signer, authority, now)
}

fn validate_token_fields(token: &SessionTokenV2, signer: Pubkey, authority: Pubkey, now: i64) -> Result<()> {
    require_keys_eq!(token.target_program, crate::ID, RestitchError::InvalidSession);
    require_keys_eq!(token.session_signer, signer, RestitchError::InvalidSession);
    require_keys_eq!(token.authority, authority, RestitchError::InvalidSession);
    require!(now < token.valid_until, RestitchError::InvalidSession);
    Ok(())
}

fn validate_scope(scope: &MoveSession, room: Pubkey, signer: Pubkey, role: u8, actual_seat: usize) -> Result<()> {
    require_keys_eq!(scope.room, room, RestitchError::InvalidSession);
    require_keys_eq!(scope.signer, signer, RestitchError::InvalidSession);
    require_eq!(scope.seat, role, RestitchError::WrongRole);
    require_eq!(actual_seat, usize::from(role), RestitchError::WrongRole);
    Ok(())
}

fn validate_authorization_room(room: &Room, key: Pubkey, owner: Pubkey, authority: Pubkey) -> Result<usize> {
    let expected = Pubkey::find_program_address(&[b"room", &room.nonce], &crate::ID).0;
    require_keys_eq!(key, expected, RestitchError::InvalidSession);
    let delegated = ephemeral_rollups_sdk::anchor::DelegationProgram::id();
    let valid_stage = (owner == crate::ID && room.status == Room::LOBBY)
        || (owner == delegated && room.status == Room::LIVE);
    require!(valid_stage, RestitchError::WrongStage);
    room.seat(authority)
}

pub fn authorize(ctx: Context<AuthorizeMoveSession>) -> Result<()> {
    let info = &ctx.accounts.room;
    let room = Room::try_deserialize(&mut &info.try_borrow_data()?[..])?;
    let seat = validate_authorization_room(&room, info.key(), *info.owner, ctx.accounts.authority.key())?;
    validate_token(&ctx.accounts.session_token, ctx.accounts.session_signer.key(), ctx.accounts.authority.key(), Clock::get()?.unix_timestamp)?;
    ctx.accounts.scope.set_inner(MoveSession {
        room: info.key(), authority: ctx.accounts.authority.key(),
        signer: ctx.accounts.session_signer.key(), seat: seat as u8,
    });
    Ok(())
}

fn validate_access(room: &Account<Room>, scope: &Account<MoveSession>, token: &Account<SessionTokenV2>, signer: Pubkey, now: i64) -> Result<Pubkey> {
    validate_scope(scope, room.key(), signer, scope.seat, room.seat(scope.authority)?)?;
    validate_token(token, signer, scope.authority, now)?;
    Ok(scope.authority)
}

pub fn apply(ctx: Context<SessionPlay>, action: Move, revision: u32, role: u8) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let scope = &ctx.accounts.scope;
    let authority = validate_access(&ctx.accounts.room, scope, &ctx.accounts.session_token, ctx.accounts.session_signer.key(), now)?;
    require_eq!(scope.seat, role, RestitchError::WrongRole);
    ctx.accounts.room.apply(authority, action, revision, now)
}

pub fn finish(ctx: Context<SessionPlay>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let authority = validate_access(&ctx.accounts.room, &ctx.accounts.scope, &ctx.accounts.session_token, ctx.accounts.session_signer.key(), now)?;
    ctx.accounts.room.finish(authority, now)
}

pub fn settle(ctx: Context<SessionSettle>) -> Result<()> {
    let a = ctx.accounts;
    validate_access(&a.room, &a.scope, &a.session_token, a.session_signer.key(), Clock::get()?.unix_timestamp)?;
    require_eq!(a.room.status, Room::COMPLETE, RestitchError::Unsettled);
    MagicIntentBundleBuilder::new(a.session_signer.to_account_info(), a.magic_context.to_account_info(), a.magic_program.to_account_info())
        .commit_and_undelegate(&[a.room.to_account_info()])
        .build_and_invoke()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_requires_matching_program_signer_authority_and_unexpired_time() {
        let authority = Pubkey::new_unique();
        let signer = Pubkey::new_unique();
        let mut token = SessionTokenV2 { authority, target_program: crate::ID, session_signer: signer, fee_payer: authority, valid_until: 100 };
        assert!(validate_token_fields(&token, signer, authority, 99).is_ok());
        assert!(validate_token_fields(&token, signer, authority, 100).is_err());
        assert!(validate_token_fields(&token, Pubkey::new_unique(), authority, 99).is_err());
        assert!(validate_token_fields(&token, signer, Pubkey::new_unique(), 99).is_err());
        token.target_program = Pubkey::new_unique();
        assert!(validate_token_fields(&token, signer, authority, 99).is_err());
    }

    #[test]
    fn session_settle_account_order_matches_client() {
        use anchor_lang::ToAccountMetas;
        let keys: Vec<Pubkey> = (0..6).map(|_| Pubkey::new_unique()).collect();
        let metas = crate::accounts::SessionSettle {
            session_signer: keys[0], room: keys[1], session_token: keys[2], scope: keys[3],
            magic_program: keys[4], magic_context: keys[5],
        }.to_account_metas(None);
        assert_eq!(metas.iter().map(|m| m.pubkey).collect::<Vec<_>>(), keys);
        assert!(metas[0].is_signer && metas[0].is_writable && metas[1].is_writable && metas[5].is_writable);
    }

    #[test]
    fn recovery_requires_a_real_room_registered_seat_and_valid_owner_stage() {
        let players = [Pubkey::new_unique(), Pubkey::new_unique()];
        let mut room = Room { nonce: [4; 16], players, ready: [true; 2], x: 6, y: -4, angle: 330, moved: [false; 2], hold_start: None, status: Room::LOBBY, revision: [0; 2], claimed: [false; 2], provisioned: [true; 2] };
        let room_key = Pubkey::find_program_address(&[b"room", &room.nonce], &crate::ID).0;
        let delegated = ephemeral_rollups_sdk::anchor::DelegationProgram::id();
        assert_eq!(validate_authorization_room(&room, room_key, crate::ID, players[0]).unwrap(), 0);
        assert!(validate_authorization_room(&room, room_key, delegated, players[0]).is_err());
        room.status = Room::LIVE;
        assert_eq!(validate_authorization_room(&room, room_key, delegated, players[1]).unwrap(), 1);
        assert!(validate_authorization_room(&room, room_key, crate::ID, players[0]).is_err());
        assert!(validate_authorization_room(&room, Pubkey::new_unique(), delegated, players[0]).is_err());
        assert!(validate_authorization_room(&room, room_key, Pubkey::new_unique(), players[0]).is_err());
        assert!(validate_authorization_room(&room, room_key, delegated, Pubkey::new_unique()).is_err());
        room.status = Room::COMPLETE;
        assert!(validate_authorization_room(&room, room_key, delegated, players[0]).is_err());
    }

    #[test]
    fn scope_requires_the_room_signer_and_correct_seat() {
        let room = Pubkey::new_unique();
        let signer = Pubkey::new_unique();
        let scope = MoveSession { room, authority: Pubkey::new_unique(), signer, seat: 0 };
        assert!(validate_scope(&scope, room, signer, 0, 0).is_ok());
        assert!(validate_scope(&scope, Pubkey::new_unique(), signer, 0, 0).is_err());
        assert!(validate_scope(&scope, room, Pubkey::new_unique(), 0, 0).is_err());
        assert!(validate_scope(&scope, room, signer, 1, 0).is_err());
        assert!(validate_scope(&scope, room, signer, 0, 1).is_err());
    }
}
