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
    solotycoon::{
        constants::MAX_ROUNDS,
        state::{Game, GameStatus, SeatKind, TurnPhase},
    },
};

const GAME_ID: u64 = 7;

fn setup() -> (LiteSVM, Keypair, Pubkey) {
    let mut svm = LiteSVM::new();
    let bytes = include_bytes!(concat!(env!("CARGO_TARGET_TMPDIR"), "/../deploy/solotycoon.so"));
    svm.add_program(solotycoon::id(), bytes).unwrap();

    let creator = Keypair::new();
    svm.airdrop(&creator.pubkey(), 10_000_000_000).unwrap();

    let game = Pubkey::find_program_address(
        &[b"game", creator.pubkey().as_ref(), &GAME_ID.to_le_bytes()],
        &solotycoon::id(),
    )
    .0;

    (svm, creator, game)
}

fn send(svm: &mut LiteSVM, ix: Instruction, payer: &Keypair) -> Result<(), String> {
    svm.expire_blockhash();
    let blockhash = svm.latest_blockhash();
    let msg = Message::new_with_blockhash(&[ix], Some(&payer.pubkey()), &blockhash);
    let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), &[payer]).unwrap();
    svm.send_transaction(tx).map(|_| ()).map_err(|e| format!("{:?}", e.err))
}

fn read_game(svm: &LiteSVM, game: &Pubkey) -> Game {
    let account = svm.get_account(game).unwrap();
    let mut data: &[u8] = &account.data;
    Game::try_deserialize(&mut data).unwrap()
}

fn ix(data: Vec<u8>, metas: Vec<anchor_lang::solana_program::instruction::AccountMeta>) -> Instruction {
    Instruction::new_with_bytes(solotycoon::id(), &data, metas)
}

/// Creator + 3 bots play a full match. The creator's client "cranks" every
/// bot turn — exactly what the real web client will do — and plays its own
/// turns with a naive buy-everything policy.
#[test]
fn test_full_match_to_completion() {
    let (mut svm, creator, game) = setup();

    send(
        &mut svm,
        ix(
            solotycoon::instruction::CreateGame { game_id: GAME_ID }.data(),
            solotycoon::accounts::CreateGame {
                game,
                creator: creator.pubkey(),
                system_program: system_program::ID,
            }
            .to_account_metas(None),
        ),
        &creator,
    )
    .unwrap();

    for _ in 0..3 {
        send(
            &mut svm,
            ix(
                solotycoon::instruction::AddBot {}.data(),
                solotycoon::accounts::AddBot { game, creator: creator.pubkey() }
                    .to_account_metas(None),
            ),
            &creator,
        )
        .unwrap();
    }

    send(
        &mut svm,
        ix(
            solotycoon::instruction::StartGame {}.data(),
            solotycoon::accounts::StartGame { game, creator: creator.pubkey() }
                .to_account_metas(None),
        ),
        &creator,
    )
    .unwrap();

    // Play until the game ends. Safety valve well above the theoretical
    // maximum number of transactions a 30-round game can need.
    let mut guard = 0;
    loop {
        let state = read_game(&svm, &game);
        if state.status == GameStatus::Ended {
            break;
        }
        guard += 1;
        assert!(guard < 1_000, "game did not terminate: {:?} round {}", state.phase, state.round);

        let current = state.seats[state.turn as usize];
        let action = match (current.kind, state.phase) {
            (SeatKind::Bot, TurnPhase::AwaitingRoll) => ix(
                solotycoon::instruction::PlayBotTurn {}.data(),
                solotycoon::accounts::PlayBotTurn { game, cranker: creator.pubkey() }
                    .to_account_metas(None),
            ),
            (SeatKind::Human, TurnPhase::AwaitingRoll) => ix(
                solotycoon::instruction::RollDice {}.data(),
                solotycoon::accounts::RollDice {
                    game,
                    payer: creator.pubkey(),
                    player: creator.pubkey(),
                    session_token: None,
                }
                .to_account_metas(None),
            ),
            (SeatKind::Human, TurnPhase::AwaitingBuyDecision) => ix(
                solotycoon::instruction::BuyProperty {}.data(),
                solotycoon::accounts::BuyProperty {
                    game,
                    payer: creator.pubkey(),
                    player: creator.pubkey(),
                    session_token: None,
                }
                .to_account_metas(None),
            ),
            other => panic!("unreachable game state: {:?}", other),
        };
        send(&mut svm, action, &creator).unwrap();
    }

    // Postconditions: a valid winner among non-bankrupt seats, sane round count.
    let state = read_game(&svm, &game);
    assert_eq!(state.status, GameStatus::Ended);
    assert!(state.winner < state.seat_count);
    assert!(!state.seats[state.winner as usize].bankrupt);
    assert!(state.round <= MAX_ROUNDS);

    // The board must be internally consistent: every owned tile's owner is a
    // real, non-bankrupt-or-cleared seat.
    for tile in state.board.iter() {
        if tile.owner != u8::MAX {
            assert!(tile.owner < state.seat_count);
            assert!(!state.seats[tile.owner as usize].bankrupt);
        }
    }
}

/// Wrong-actor calls must bounce: rolling for a bot, cranking a human.
#[test]
fn test_wrong_actor_rejected() {
    let (mut svm, creator, game) = setup();

    send(
        &mut svm,
        ix(
            solotycoon::instruction::CreateGame { game_id: GAME_ID }.data(),
            solotycoon::accounts::CreateGame {
                game,
                creator: creator.pubkey(),
                system_program: system_program::ID,
            }
            .to_account_metas(None),
        ),
        &creator,
    )
    .unwrap();
    send(
        &mut svm,
        ix(
            solotycoon::instruction::AddBot {}.data(),
            solotycoon::accounts::AddBot { game, creator: creator.pubkey() }.to_account_metas(None),
        ),
        &creator,
    )
    .unwrap();
    send(
        &mut svm,
        ix(
            solotycoon::instruction::StartGame {}.data(),
            solotycoon::accounts::StartGame { game, creator: creator.pubkey() }
                .to_account_metas(None),
        ),
        &creator,
    )
    .unwrap();

    // Seat 0 (human creator) is up first: cranking a bot turn must fail.
    let result = send(
        &mut svm,
        ix(
            solotycoon::instruction::PlayBotTurn {}.data(),
            solotycoon::accounts::PlayBotTurn { game, cranker: creator.pubkey() }
                .to_account_metas(None),
        ),
        &creator,
    );
    assert!(result.is_err(), "cranking a human's turn should fail");

    // A stranger rolling on the human's behalf must fail.
    let stranger = Keypair::new();
    svm.airdrop(&stranger.pubkey(), 1_000_000_000).unwrap();
    let result = send(
        &mut svm,
        ix(
            solotycoon::instruction::RollDice {}.data(),
            solotycoon::accounts::RollDice {
                game,
                payer: stranger.pubkey(),
                player: stranger.pubkey(),
                session_token: None,
            }
            .to_account_metas(None),
        ),
        &stranger,
    );
    assert!(result.is_err(), "rolling for someone else should fail");
}
