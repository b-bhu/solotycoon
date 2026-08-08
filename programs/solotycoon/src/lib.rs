pub mod constants;
pub mod error;
pub mod instructions;
pub mod logic;
pub mod state;

use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::ephemeral;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("6Z1eByoDtZdHZnSnQCri6xNhZD6U1tcUMe98A2kz3kQt");

#[ephemeral]
#[program]
pub mod solotycoon {
    use super::*;

    pub fn create_game(ctx: Context<CreateGame>, game_id: u64) -> Result<()> {
        instructions::create_game::handle_create_game(ctx, game_id)
    }

    pub fn join_game(ctx: Context<JoinGame>) -> Result<()> {
        instructions::join_game::handle_join_game(ctx)
    }

    pub fn add_bot(ctx: Context<AddBot>) -> Result<()> {
        instructions::add_bot::handle_add_bot(ctx)
    }

    pub fn start_game(ctx: Context<StartGame>) -> Result<()> {
        instructions::start_game::handle_start_game(ctx)
    }

    pub fn roll_dice(ctx: Context<RollDice>) -> Result<()> {
        instructions::roll_dice::handle_roll_dice(ctx)
    }

    pub fn buy_property(ctx: Context<BuyProperty>) -> Result<()> {
        instructions::buy_property::handle_buy_property(ctx)
    }

    pub fn end_turn(ctx: Context<EndTurn>) -> Result<()> {
        instructions::end_turn::handle_end_turn(ctx)
    }

    pub fn play_bot_turn(ctx: Context<PlayBotTurn>) -> Result<()> {
        instructions::play_bot_turn::handle_play_bot_turn(ctx)
    }

    pub fn force_skip(ctx: Context<ForceSkip>) -> Result<()> {
        instructions::force_skip::handle_force_skip(ctx)
    }

    pub fn pay_bail(ctx: Context<PayBail>) -> Result<()> {
        instructions::pay_bail::handle_pay_bail(ctx)
    }

    pub fn delegate_game(ctx: Context<DelegateGame>, game_id: u64) -> Result<()> {
        instructions::delegate_game::handle_delegate_game(ctx, game_id)
    }

    pub fn settle_game(ctx: Context<SettleGame>) -> Result<()> {
        instructions::settle_game::handle_settle_game(ctx)
    }
}
