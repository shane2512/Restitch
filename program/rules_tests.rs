use super::*;

fn room() -> Room {
    Room {
        nonce: [0; 16],
        players: [Pubkey::new_unique(), Pubkey::new_unique()],
        ready: [true; 2],
        x: 6,
        y: -4,
        angle: 330,
        moved: [false; 2],
        hold_start: None,
        status: Room::LIVE,
        revision: [0; 2],
        claimed: [false; 2],
        provisioned: [true; 2],
    }
}

#[test]
fn hold_requires_both_roles_and_restarts_after_an_interruption() {
    let mut r = room();
    let [a, b] = r.players;
    assert!(r
        .apply(Pubkey::new_unique(), Move::Translate(0, 0), 0, 10)
        .is_err());
    assert!(r.apply(a, Move::Rotate(0), 0, 10).is_err());
    assert!(r.apply(a, Move::Translate(i16::MIN, 0), 0, 10).is_err());
    assert!(r.apply(b, Move::Rotate(360), 0, 10).is_err());
    r.apply(a, Move::Translate(0, 0), 0, 10).unwrap();
    assert!(r.finish(a, 30).is_err());
    assert!(r.apply(a, Move::Translate(4, 0), 0, 11).is_err());
    r.apply(b, Move::Rotate(357), 0, 12).unwrap();
    assert_eq!(r.hold_start, Some(12));
    assert!(r.finish(a, 14).is_err());
    r.apply(a, Move::Translate(3, 0), 1, 14).unwrap();
    assert_eq!(r.hold_start, None);
    assert!(r.finish(b, 50).is_err());
    r.apply(a, Move::Translate(1, 0), 2, 50).unwrap();
    assert!(r.finish(a, 52).is_err());
    r.finish(b, 53).unwrap();
    assert!(r.apply(a, Move::Translate(3, 0), 3, 54).is_err());
}

#[test]
fn claim_rules_are_per_seat_per_room() {
    let mut first = room();
    let mut other = room();
    assert!(first.check_claim(0, 0).is_err());
    first.status = Room::COMPLETE;
    other.status = Room::COMPLETE;
    assert!(first.check_claim(0, 1).is_err());
    assert!(first.check_claim(0, 0).is_ok());
    first.claimed[0] = true;
    assert!(first.check_claim(0, 0).is_err());
    assert!(first.check_claim(1, 1).is_ok());
    assert!(other.check_claim(0, 0).is_ok());
}

#[test]
fn edition_artwork_survives_the_longest_room_encoding_and_legacy_claims() {
    assert_eq!(ART_OFFSET, 120);
    let uri = "https://example.org/edition.json";
    let key = Pubkey::new_unique();
    let mut bytes = [0; ART_OFFSET + 1];
    let mut r = room();
    r.hold_start = Some(12345);
    for (index, title) in TITLES.iter().enumerate() {
        bytes[ART_OFFSET] = index as u8;
        r.try_serialize(&mut &mut bytes[..]).unwrap();
        assert_eq!(bytes[ART_OFFSET], index as u8);
        for number in 1..=2 {
            let (name, url) = editions::edition_details(&bytes, uri, key, number).unwrap();
            assert_eq!(name, format!("{title} #0{number}/02"));
            assert!(name.len() <= 32);
            let suffix = if index == 0 { String::new() } else { format!("-{index}") };
            assert_eq!(url, format!("https://example.org/edition{suffix}.json#{key}/{number}"));
        }
    }
    assert_eq!(editions::edition_details(&bytes[..ART_OFFSET], uri, key, 1).unwrap().0, "Tideline #01/02");
    assert!(editions::edition_details(&bytes, "", key, 1).is_err());
    bytes[ART_OFFSET] = 255;
    assert!(editions::edition_details(&bytes, uri, key, 1).is_err());
}
