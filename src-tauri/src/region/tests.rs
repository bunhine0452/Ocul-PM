use super::*;

#[test]
fn the_built_in_place_can_hold_a_project() {
    let region = built_in().unwrap();
    assert!(!region.chosen);
    assert!(
        region.buildings.len() >= 3_000,
        "{}",
        region.buildings.len()
    );
    assert!(!region.water.is_empty() && !region.roads.is_empty() && !region.names.is_empty());
}

#[test]
fn a_place_is_kept_per_project_and_falls_back_to_the_built_in_one() {
    let dir = tempfile::tempdir().unwrap();
    let home = load(dir.path(), 7).unwrap();
    let moved = Region {
        place: "애월리".into(),
        ..home.clone()
    };
    save(dir.path(), 7, &moved).unwrap();
    assert_eq!(load(dir.path(), 7).unwrap().place, "애월리");
    assert_eq!(load(dir.path(), 8).unwrap().place, home.place);
    std::fs::write(file_of(dir.path(), 7), "{").unwrap();
    assert_eq!(
        load(dir.path(), 7).unwrap().place,
        home.place,
        "깨진 파일은 기본으로"
    );
    save(dir.path(), 7, &moved).unwrap();
    forget(dir.path(), 7);
    assert_eq!(load(dir.path(), 7).unwrap().place, home.place);
}

#[test]
fn only_the_typed_words_leave_and_only_to_the_two_hosts() {
    let url = find_url("성수동 & x=1", "ko").unwrap();
    assert_eq!(url.host_str(), Some("nominatim.openstreetmap.org"));
    let sent: Vec<_> = url.query_pairs().map(|(k, v)| format!("{k}={v}")).collect();
    assert_eq!(
        sent,
        [
            "q=성수동 & x=1",
            "format=jsonv2",
            "limit=14",
            "accept-language=ko"
        ]
    );

    let good = "https://tiles.openfreemap.org/planet/20261220_pt/{z}/{x}/{y}.pbf";
    assert_eq!(
        tile_url(good, (13974, 6345)).unwrap().as_str(),
        "https://tiles.openfreemap.org/planet/20261220_pt/14/13974/6345.pbf"
    );
    for elsewhere in [
        "https://example.invalid/{z}/{x}/{y}.pbf",
        "http://tiles.openfreemap.org/planet/{z}",
        "",
    ] {
        assert!(tile_url(elsewhere, (1, 1)).is_err(), "{elsewhere}");
    }
}

#[test]
fn places_come_before_shops_and_say_where_they_are() {
    let body = r#"[
      {"name":"해운대","display_name":"해운대, 토정로, 마포구, 서울특별시, 04076, 대한민국","category":"amenity","lat":"37.54","lon":"126.94"},
      {"name":"해운대","display_name":"해운대, 우동, 해운대구, 부산광역시, 48093, 대한민국","category":"railway","lat":"35.1637","lon":"129.1586"},
      {"name":"해운대","display_name":"해운대, 우동, 해운대구, 부산광역시, 48093, 대한민국","category":"railway","lat":"35.1638","lon":"129.1587"},
      {"name":"","display_name":"해운대해수욕장, 우동, 부산광역시","category":"natural","lat":"35.158","lon":"129.16"},
      {"name":"이상한 곳","display_name":"x","category":"place","lat":"north","lon":"1"}
    ]"#;
    let hits = hits_from(body.as_bytes()).unwrap();
    let shown: Vec<_> = hits
        .iter()
        .map(|h| format!("{} / {}", h.name, h.detail))
        .collect();
    assert_eq!(
        shown,
        [
            "해운대해수욕장 / 우동, 부산광역시",
            "해운대 / 우동, 해운대구, 부산광역시, 대한민국",
            "해운대 / 토정로, 마포구, 서울특별시, 대한민국",
        ]
    );
    assert!(hits_from(b"<html>").is_err());
}

#[test]
fn broken_tiles_are_refused_without_a_panic() {
    assert!(mvt::read(&[0x1a, 0xff, 0xff, 0xff, 0xff, 0x0f], build::LAYERS).is_none());
    assert!(mvt::read(&[0x1a, 0x03, 0x0a, 0x09, 0x61], build::LAYERS).is_none());
    assert!(mvt::read(&[], build::LAYERS).unwrap().is_empty());
    // 어디서 끊겨도 마찬가지다.
    let tile = sample_tile();
    for cut in 0..tile.len() {
        let _ = mvt::read(&tile[..cut], build::LAYERS);
    }
    let read = mvt::read(&tile, build::LAYERS).unwrap();
    assert_eq!(
        read[0].features[0].parts,
        [vec![(2, 2), (12, 2), (12, 12), (2, 12)]]
    );
    assert_eq!(read[0].features[0].tags["class"], "house");
}

/// 네모 하나가 든 `building` 층 — 손으로 짠 타일.
fn sample_tile() -> Vec<u8> {
    let chunk = |key: u8, body: &[u8]| [&[key, body.len() as u8], body].concat();
    let geometry = [9, 4, 4, 26, 20, 0, 0, 20, 19, 0, 15];
    let feature = [chunk(0x12, &[0, 0]), vec![0x18, 3], chunk(0x22, &geometry)].concat();
    let layer = [
        chunk(0x0a, b"building"),
        chunk(0x12, &feature),
        chunk(0x1a, b"class"),
        chunk(0x22, &chunk(0x0a, b"house")),
        vec![0x28, 0x80, 0x20],
    ]
    .concat();
    chunk(0x1a, &layer)
}

#[test]
fn a_place_off_the_map_is_refused_before_anything_leaves() {
    let far = PlaceHit {
        name: "x".into(),
        detail: String::new(),
        lat: 89.0,
        lon: 0.0,
    };
    let err = tauri::async_runtime::block_on(draw(&far, 10)).unwrap_err();
    assert_eq!(err.code, "map_place_invalid");
}

/// 앱에 든 동네를 다시 굽는다 — 앱이 동네를 고를 때와 같은 길로. 네트워크를 쓰니 손으로만:
/// `cargo test --lib bake_the_built_in_place -- --ignored`
#[test]
#[ignore = "네트워크로 받아 src/region/seongsu.json 을 다시 쓴다"]
fn bake_the_built_in_place() {
    let place = PlaceHit {
        name: "서울 성수동".into(),
        detail: String::new(),
        lat: 37.5446,
        lon: 127.0557,
    };
    let mut region = tauri::async_runtime::block_on(draw(&place, 1_800)).unwrap();
    region.chosen = false;
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/src/region/seongsu.json");
    std::fs::write(path, serde_json::to_string(&region).unwrap() + "\n").unwrap();
}
