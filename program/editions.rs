use super::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    metadata::{self, mpl_token_metadata::types::DataV2, Metadata},
    token::{self, spl_token::instruction::AuthorityType, Mint, Token, TokenAccount},
};

#[derive(Accounts)]
#[instruction(slot: u8)]
pub struct Provision<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut, seeds = [b"room", &room.nonce], bump, constraint = room.players[0] == payer.key() @ RestitchError::WrongWallet)]
    pub room: Account<'info, Room>,
    #[account(init, payer = payer, seeds = [b"edition", room.key().as_ref(), &[slot]], bump,
        mint::decimals = 0, mint::authority = room)]
    pub mint: Account<'info, Mint>,
    #[account(init, payer = payer, associated_token::mint = mint, associated_token::authority = room)]
    pub vault: Account<'info, TokenAccount>,
    /// CHECK: Only the canonical Metaplex metadata PDA for this mint may be initialized.
    #[account(mut, seeds = [b"metadata", metadata::ID.as_ref(), mint.key().as_ref()], bump,
        seeds::program = metadata::ID)]
    pub metadata: UncheckedAccount<'info>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub metadata_program: Program<'info, Metadata>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(Accounts)]
#[instruction(slot: u8)]
pub struct Claim<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut, seeds = [b"room", &room.nonce], bump)]
    pub room: Account<'info, Room>,
    #[account(seeds = [b"edition", room.key().as_ref(), &[slot]], bump)]
    pub mint: Account<'info, Mint>,
    #[account(mut, associated_token::mint = mint, associated_token::authority = room)]
    pub vault: Account<'info, TokenAccount>,
    #[account(init_if_needed, payer = payer, associated_token::mint = mint, associated_token::authority = payer)]
    pub destination: Account<'info, TokenAccount>,
    /// CHECK: The fixed Magic context is absent on Solana and initialized on the ER.
    #[account(address = ephemeral_rollups_sdk::consts::MAGIC_CONTEXT_ID,
        owner = anchor_lang::system_program::ID, constraint = magic_context.data_is_empty() @ RestitchError::Unsettled)]
    pub magic_context: UncheckedAccount<'info>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub(super) fn edition_details(data: &[u8], uri: &str, room: Pubkey, number: u8) -> Result<(String, String)> {
    // Existing 120-byte accounts have only Tideline editions.
    let artwork = data.get(ART_OFFSET).copied().unwrap_or(0);
    let title = TITLES.get(usize::from(artwork)).ok_or(RestitchError::Bounds)?;
    let metadata_uri = if artwork != 0 {
        let origin = uri.strip_suffix("/edition.json").ok_or(RestitchError::Bounds)?;
        require!(origin.starts_with("https://"), RestitchError::Bounds);
        format!("{origin}/edition-{artwork}.json#{room}/{number}")
    } else if uri.is_empty() {
        String::new()
    } else {
        format!("{uri}#{room}/{number}")
    };
    require!(metadata_uri.len() <= 200, RestitchError::Bounds);
    Ok((format!("{title} #0{number}/02"), metadata_uri))
}

pub fn provision(ctx: Context<Provision>, slot: u8) -> Result<()> {
    let a = ctx.accounts;
    require!(slot < 2, RestitchError::Bounds);
    require_eq!(a.room.status, Room::LOBBY, RestitchError::WrongStage);
    let bump = [ctx.bumps.room];
    let nonce = a.room.nonce;
    let seeds: &[&[&[u8]]] = &[&[b"room", &nonce, &bump]];
    let token_program = a.token_program.key();
    let room = a.room.to_account_info();
    let mint = a.mint.to_account_info();
    let number = slot + 1;
    let uri = option_env!("RESTITCH_METADATA_URI").unwrap_or("");
    let (name, metadata_uri) = edition_details(&room.try_borrow_data()?, uri, a.room.key(), number)?;
    metadata::create_metadata_accounts_v3(
        CpiContext::new_with_signer(
            a.metadata_program.key(),
            metadata::CreateMetadataAccountsV3 {
                metadata: a.metadata.to_account_info(),
                mint: mint.clone(),
                mint_authority: room.clone(),
                payer: a.payer.to_account_info(),
                update_authority: room.clone(),
                system_program: a.system_program.to_account_info(),
                rent: a.rent.to_account_info(),
            },
            seeds,
        ),
        DataV2 {
            name,
            symbol: "STITCH".to_string(),
            uri: metadata_uri,
            seller_fee_basis_points: 0,
            creators: None,
            collection: None,
            uses: None,
        },
        false,
        true,
        None,
    )?;
    token::mint_to(
        CpiContext::new_with_signer(
            token_program,
            token::MintTo {
                mint: mint.clone(),
                to: a.vault.to_account_info(),
                authority: room.clone(),
            },
            seeds,
        ),
        1,
    )?;
    token::set_authority(
        CpiContext::new_with_signer(
            token_program,
            token::SetAuthority {
                account_or_mint: mint,
                current_authority: room,
            },
            seeds,
        ),
        AuthorityType::MintTokens,
        None,
    )?;
    a.room.provisioned[usize::from(slot)] = true;
    Ok(())
}

pub fn claim(ctx: Context<Claim>, slot: u8) -> Result<()> {
    let a = ctx.accounts;
    let seat = a.room.seat(a.payer.key())?;
    let slot = usize::from(slot);
    a.room.check_claim(seat, slot)?;
    let bump = [ctx.bumps.room];
    let nonce = a.room.nonce;
    let seeds: &[&[&[u8]]] = &[&[b"room", &nonce, &bump]];
    token::transfer_checked(
        CpiContext::new_with_signer(
            a.token_program.key(),
            token::TransferChecked {
                from: a.vault.to_account_info(),
                mint: a.mint.to_account_info(),
                to: a.destination.to_account_info(),
                authority: a.room.to_account_info(),
            },
            seeds,
        ),
        1,
        0,
    )?;
    a.room.claimed[slot] = true;
    Ok(())
}
