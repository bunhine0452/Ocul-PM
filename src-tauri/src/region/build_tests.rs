use super::*;

fn feature(shape: Shape, tags: &[(&str, &str)], parts: Vec<Vec<(i32, i32)>>) -> Feature {
    Feature {
        shape,
        tags: tags
            .iter()
            .map(|(k, v)| ((*k).into(), (*v).into()))
            .collect(),
        parts,
    }
}

fn layer(name: &str, features: Vec<Feature>) -> Layer {
    Layer {
        name: name.into(),
        extent: 4096.0,
        features,
    }
}

fn block(x: i32, y: i32, side: i32) -> Vec<(i32, i32)> {
    vec![(x, y), (x + side, y), (x + side, y + side), (x, y + side)]
}

/// 서울 성수동쯤 — 타일 한 변이 약 1.94km.
fn center() -> Center {
    Center::at(37.5446, 127.0557)
}

fn unpack(v: &[i32]) -> Vec<(i32, i32)> {
    let (mut x, mut y) = (0, 0);
    v.as_chunks::<2>()
        .0
        .iter()
        .map(|d| {
            x += d[0];
            y += d[1];
            (x, y)
        })
        .collect()
}

#[test]
fn the_picked_place_sits_in_the_middle_of_nine_tiles() {
    let c = center();
    assert_eq!((c.x.floor(), c.y.floor()), (13974.0, 6345.0));
    assert_eq!(c.tiles().len(), 9);
    assert!((1930.0..1950.0).contains(&c.size));
    assert!(c.reach() >= c.size);
    // 극지방과 날짜 변경선에서도 타일 번호가 지구 안이다.
    assert!(Center::at(-90.0, 0.0)
        .tiles()
        .iter()
        .all(|t| t.1 < 1 << ZOOM));
    assert!(Center::at(0.0, 179.99)
        .tiles()
        .iter()
        .all(|t| t.0 < 1 << ZOOM));
}

#[test]
fn a_building_on_the_edge_of_two_tiles_stands_once() {
    let c = center();
    let (x, y) = (c.x.floor() as u32, c.y.floor() as u32);
    // 같은 건물이 왼쪽 타일의 끝과 오른쪽 타일의 시작에 걸쳐 두 번 실린다.
    let left = layer(
        "building",
        vec![feature(Shape::Polygon, &[], vec![block(4080, 100, 40)])],
    );
    let right = layer(
        "building",
        vec![feature(Shape::Polygon, &[], vec![block(-16, 100, 40)])],
    );
    let region = assemble(
        "x",
        c,
        vec![((x, y), vec![left]), ((x + 1, y), vec![right])],
        0,
        100,
    );
    assert_eq!(region.buildings.len(), 1);
}

#[test]
fn courtyards_are_not_buildings_and_water_keeps_its_islands() {
    let c = center();
    let tile = (c.x.floor() as u32, c.y.floor() as u32);
    let hole: Vec<_> = block(140, 140, 20).into_iter().rev().collect();
    let island: Vec<_> = block(1200, 1200, 200).into_iter().rev().collect();
    let layers = vec![
        layer(
            "building",
            vec![feature(
                Shape::Polygon,
                &[],
                vec![block(100, 100, 100), hole],
            )],
        ),
        layer(
            "water",
            vec![feature(
                Shape::Polygon,
                &[("class", "river")],
                vec![block(1000, 1000, 900), island],
            )],
        ),
    ];
    let region = assemble("x", c, vec![(tile, layers)], 0, 100);
    assert_eq!(region.buildings.len(), 1);
    assert_eq!((region.water.len(), region.water[0].rings.len()), (1, 2));
}

#[test]
fn a_thinly_mapped_place_gets_houses_along_its_streets() {
    let c = center();
    let tile = (c.x.floor() as u32, c.y.floor() as u32);
    let (px, py) = ((c.x.fract() * 4096.0) as i32, (c.y.fract() * 4096.0) as i32);
    let street = feature(
        Shape::Line,
        &[("class", "minor")],
        vec![vec![(px - 900, py), (px + 900, py)]],
    );
    let tunnel = feature(
        Shape::Line,
        &[("class", "primary"), ("brunnel", "tunnel")],
        vec![vec![(px, py - 900), (px, py + 900)]],
    );
    let region = assemble(
        "x",
        c,
        vec![(tile, vec![layer("transportation", vec![street, tunnel])])],
        40,
        100,
    );
    assert_eq!((region.buildings.len(), region.roads.len()), (40, 1));
    // 가운데에서 가까운 것부터 선다.
    let far = |v: &Vec<i32>| unpack(v)[0].0.abs();
    assert!(far(&region.buildings[0]) < far(&region.buildings[39]));
}

#[test]
fn a_river_is_named_once_along_its_course_and_never_upside_down() {
    let c = center();
    let tile = (c.x.floor() as u32, c.y.floor() as u32);
    let tags = [
        ("class", "river"),
        ("name", "중랑천"),
        ("name:en", "Jungnangcheon"),
    ];
    let flow = |y| feature(Shape::Line, &tags, vec![vec![(2000, y), (1000, y)]]);
    let region = assemble(
        "x",
        c,
        vec![(tile, vec![layer("waterway", vec![flow(500), flow(520)])])],
        0,
        10,
    );
    assert_eq!(region.names.len(), 1);
    let n = &region.names[0];
    assert_eq!(
        (n.kind, n.angle, n.name_en.as_deref()),
        (0, 0, Some("Jungnangcheon"))
    );
}
