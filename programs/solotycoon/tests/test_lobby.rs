use {
    anchor_lang::{
        prelude::Pubkey,
        solana_program::{instruction::Instruction, system_program},
        AccountDeserialize, InstructionData, ToAccountMetas,
    },
    litesvm::LiteSVM,
    solana_keypair::Keypair,
    solana_message::{Message, VersionedMessage},
    solana_signer::Signer,
    solana_transaction::versioned::VersionedTransaction,
    solotycoon::state::{Game, GameStatus, SeatKind},
};

const GAME_ID: u64 = 1;

/// Boot a fresh simulated chain with our program installed and a funded wallet.
fn setup() -> (LiteSVM, Keypair, Pubkey) {
    let mut svm = LiteSVM::new();
    let bytes = include_bytes!(concat!(env!("CARGO_TARGET_TMPDIR"), "/../deploy/solotycoon.so"));
    svm.add_program(solotycoon::id(), bytes).unwrap();

    let creator = Keypair::new();
    svm.airdrop(&creator.pubkey(), 1_000_000_000).unwrap();

    let game = Pubkey::find_program_address(
        &[b"game", creator.pubkey().as_ref(), &GAME_ID.to_le_bytes()],
        &solotycoon::id(),
    )
    .0;

    (svm, creator, game)
}

/// Build, sign, and send one instruction. Returns Err if the transaction failed.
fn send(svm: &mut LiteSVM, ix: Instruction, payer: &Keypair) -> Result<(), String> {
    // Identical back-to-back transactions trip Solana's replay protection
    // ("AlreadyProcessed"), so advance the blockhash to make each tx unique.
    svm.expire_blockhash();
    let blockhash = svm.latest_blockhash();
    let msg = Message::new_with_blockhash(&[ix], Some(&payer.pubkey()), &blockhash);
    let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), &[payer]).unwrap();
    svm.send_transaction(tx).map(|_| ()).map_err(|e| format!("{:?}", e.err))
}

/// Fetch the game account from the simulated chain and decode it.
fn read_game(svm: &LiteSVM, game: &Pubkey) -> Game {
    let account = svm.get_account(game).unwrap();
    let mut data: &[u8] = &account.data;
    Game::try_deserialize(&mut data).unwrap()
}

fn create_game_ix(creator: &Keypair, game: Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        solotycoon::id(),
        &solotycoon::instruction::CreateGame { game_id: GAME_ID }.data(),
        solotycoon::accounts::CreateGame {
            game,
            creator: creator.pubkey(),
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

fn join_game_ix(player: &Keypair, game: Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        solotycoon::id(),
        &solotycoon::instruction::JoinGame {}.data(),
        solotycoon::accounts::JoinGame { game, player: player.pubkey() }.to_account_metas(None),
    )
}

fn add_bot_ix(creator: &Keypair, game: Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        solotycoon::id(),
        &solotycoon::instruction::AddBot {}.data(),
        solotycoon::accounts::AddBot { game, creator: creator.pubkey() }.to_account_metas(None),
    )
}

fn start_game_ix(creator: &Keypair, game: Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        solotycoon::id(),
        &solotycoon::instruction::StartGame {}.data(),
        solotycoon::accounts::StartGame { game, creator: creator.pubkey() }.to_account_metas(None),
    )
}

#[test]
fn test_full_lobby_flow() {
    let (mut svm, creator, game) = setup();

    // 1. Creator opens a lobby and automatically takes seat 0.
    send(&mut svm, create_game_ix(&creator, game), &creator).unwrap();
    let state = read_game(&svm, &game);
    assert_eq!(state.status, GameStatus::Lobby);
    assert_eq!(state.seat_count, 1);
    assert_eq!(state.seats[0].kind, SeatKind::Human);
    assert_eq!(state.seats[0].player, creator.pubkey());
    assert_eq!(state.seats[0].balance, 1_500);

    // 2. A second human joins.
    let joiner = Keypair::new();
    svm.airdrop(&joiner.pubkey(), 1_000_000_000).unwrap();
    send(&mut svm, join_game_ix(&joiner, game), &joiner).unwrap();
    let state = read_game(&svm, &game);
    assert_eq!(state.seat_count, 2);
    assert_eq!(state.seats[1].kind, SeatKind::Human);
    assert_eq!(state.seats[1].player, joiner.pubkey());

    // 3. Creator adds a bot.
    send(&mut svm, add_bot_ix(&creator, game), &creator).unwrap();
    let state = read_game(&svm, &game);
    assert_eq!(state.seat_count, 3);
    assert_eq!(state.seats[2].kind, SeatKind::Bot);
    assert_eq!(state.seats[2].player, Pubkey::default());

    // 4. Creator starts the match.
    send(&mut svm, start_game_ix(&creator, game), &creator).unwrap();
    let state = read_game(&svm, &game);
    assert_eq!(state.status, GameStatus::Active);
    assert!(state.turn_deadline != 0);
}

#[test]
fn test_cannot_start_alone() {
    let (mut svm, creator, game) = setup();
    send(&mut svm, create_game_ix(&creator, game), &creator).unwrap();

    // Only 1 seat filled — starting must fail with NotEnoughPlayers.
    let result = send(&mut svm, start_game_ix(&creator, game), &creator);
    assert!(result.is_err(), "starting a 1-player game should fail");

    // And the game must be untouched — failed transactions change nothing.
    let state = read_game(&svm, &game);
    assert_eq!(state.status, GameStatus::Lobby);
    assert_eq!(state.seat_count, 1);
}

#[test]
fn test_same_player_cannot_join_twice() {
    let (mut svm, creator, game) = setup();
    send(&mut svm, create_game_ix(&creator, game), &creator).unwrap();

    let joiner = Keypair::new();
    svm.airdrop(&joiner.pubkey(), 1_000_000_000).unwrap();
    send(&mut svm, join_game_ix(&joiner, game), &joiner).unwrap();

    // Second join by the same wallet must fail with AlreadySeated.
    let result = send(&mut svm, join_game_ix(&joiner, game), &joiner);
    assert!(result.is_err(), "joining twice should fail");

    let state = read_game(&svm, &game);
    assert_eq!(state.seat_count, 2);
}

#[test]
fn test_only_creator_can_add_bot() {
    let (mut svm, creator, game) = setup();
    send(&mut svm, create_game_ix(&creator, game), &creator).unwrap();

    // A random wallet trying to add a bot must be rejected by has_one.
    let stranger = Keypair::new();
    svm.airdrop(&stranger.pubkey(), 1_000_000_000).unwrap();
    let ix = Instruction::new_with_bytes(
        solotycoon::id(),
        &solotycoon::instruction::AddBot {}.data(),
        solotycoon::accounts::AddBot { game, creator: stranger.pubkey() }.to_account_metas(None),
    );
    let result = send(&mut svm, ix, &stranger);
    assert!(result.is_err(), "non-creator adding a bot should fail");

    let state = read_game(&svm, &game);
    assert_eq!(state.seat_count, 1);
}

#[test]
fn test_lobby_full() {
    let (mut svm, creator, game) = setup();
    send(&mut svm, create_game_ix(&creator, game), &creator).unwrap();

    // Fill the remaining 3 seats with bots.
    for _ in 0..3 {
        send(&mut svm, add_bot_ix(&creator, game), &creator).unwrap();
    }

    // Seat 5 does not exist — both bot and human entry must fail with GameFull.
    let result = send(&mut svm, add_bot_ix(&creator, game), &creator);
    assert!(result.is_err(), "5th bot should fail");

    let late_joiner = Keypair::new();
    svm.airdrop(&late_joiner.pubkey(), 1_000_000_000).unwrap();
    let result = send(&mut svm, join_game_ix(&late_joiner, game), &late_joiner);
    assert!(result.is_err(), "joining a full game should fail");

    let state = read_game(&svm, &game);
    assert_eq!(state.seat_count, 4);
}

#[test]
fn test_cannot_join_after_start() {
    let (mut svm, creator, game) = setup();
    send(&mut svm, create_game_ix(&creator, game), &creator).unwrap();
    send(&mut svm, add_bot_ix(&creator, game), &creator).unwrap();
    send(&mut svm, start_game_ix(&creator, game), &creator).unwrap();

    // Game is Active — late joins must fail with NotInLobby.
    let late_joiner = Keypair::new();
    svm.airdrop(&late_joiner.pubkey(), 1_000_000_000).unwrap();
    let result = send(&mut svm, join_game_ix(&late_joiner, game), &late_joiner);
    assert!(result.is_err(), "joining an active game should fail");
}
