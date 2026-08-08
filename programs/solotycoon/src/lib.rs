pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("6Z1eByoDtZdHZnSnQCri6xNhZD6U1tcUMe98A2kz3kQt");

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

}
