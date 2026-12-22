use super::*;

fn square(x: f64, y: f64, side: f64) -> Vec<Pt> {
    vec![(x, y), (x + side, y), (x + side, y + side), (x, y + side)]
}

#[test]
fn thinning_keeps_corners_and_drops_points_on_the_way() {
    let line = [(0.0, 0.0), (5.0, 0.1), (10.0, 0.0), (10.0, 10.0)];
    assert_eq!(
        simplify(&line, 0.5),
        [(0.0, 0.0), (10.0, 0.0), (10.0, 10.0)]
    );
    let ring = [
        (0.0, 0.0),
        (5.0, 0.0),
        (10.0, 0.0),
        (10.0, 5.0),
        (10.0, 10.0),
        (0.0, 10.0),
    ];
    assert_eq!(simplify_ring(&ring, 0.5).len(), 4);
}

#[test]
fn a_hole_has_the_other_sign() {
    let outer = square(0.0, 0.0, 10.0);
    let hole: Vec<Pt> = outer.iter().rev().copied().collect();
    assert_eq!((signed_area(&outer), signed_area(&hole)), (100.0, -100.0));
}

#[test]
fn a_taken_place_cannot_be_built_on_but_a_courtyard_can() {
    let mut ground = Ground::new(100.0);
    ground.take_area(&[square(-40.0, -40.0, 80.0), square(-20.0, -20.0, 40.0)]);
    assert!(!ground.build(&square(-38.0, -38.0, 10.0)), "벽 위");
    assert!(ground.build(&square(-6.0, -6.0, 10.0)), "안마당");
    assert!(!ground.build(&square(-6.0, -6.0, 10.0)), "두 번은 안 된다");
    assert!(!ground.build(&square(95.0, 0.0, 10.0)), "땅 밖");
}

#[test]
fn lots_line_both_sides_of_a_street_nearest_first() {
    let street = vec![(-200.0, 0.0), (200.0, 0.0)];
    let mut ground = Ground::new(300.0);
    ground.take_line(&street, 5.0);
    let lots = lots_along(std::slice::from_ref(&street), &mut ground, 7.0, 20);
    assert_eq!(lots.len(), 20);
    let above = lots.iter().filter(|l| middle(l).1 < 0.0).count();
    assert_eq!(above, 10);
    assert!(lots.iter().all(|l| middle(l).0.abs() < 110.0));
    // 모자라면 뒷줄까지 — 그래도 끝은 있다.
    let mut empty = Ground::new(300.0);
    let many = lots_along(&[street], &mut empty, 7.0, 10_000);
    assert!(many.len() > 60 && many.len() < 300, "{}", many.len());
}
