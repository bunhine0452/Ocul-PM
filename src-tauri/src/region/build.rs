//! 벡터 타일 → 우리 지도 한 장 (`Region`). 네트워크도 디스크도 없다 — 같은 타일이면 같은 지도다.

use std::collections::HashMap;

use super::mvt::{Feature, Layer, Shape};
use super::shape::{dist, lots_along, middle, signed_area, simplify, simplify_ring, Ground, Pt};
use super::{Region, RegionArea, RegionName, RegionRoad};

/// 읽는 층 — 나머지(가게 · 번지 …)는 풀지 않는다.
pub const LAYERS: &[&str] = &[
    "building",
    "landcover",
    "landuse",
    "park",
    "place",
    "poi",
    "transportation",
    "transportation_name",
    "water",
    "waterway",
];

/// 타일의 확대 단계 — 건물이 한 채씩 갈라져 있는 첫 단계다.
pub const ZOOM: u32 = 14;
const EARTH_M: f64 = 40_075_016.686;

/// 고른 곳의 타일 좌표(소수)와 타일 한 변의 길이(m).
#[derive(Debug, Clone, Copy)]
pub struct Center {
    pub x: f64,
    pub y: f64,
    pub size: f64,
}

impl Center {
    pub fn at(lat: f64, lon: f64) -> Self {
        let n = f64::from(1_u32 << ZOOM);
        let lat = lat.clamp(-85.0, 85.0).to_radians();
        Self {
            x: (lon + 180.0) / 360.0 * n,
            y: (1.0 - lat.tan().asinh() / std::f64::consts::PI) / 2.0 * n,
            size: EARTH_M / n * lat.cos(),
        }
    }

    /// 가운데를 둘러싼 타일 아홉 장의 번호.
    pub fn tiles(&self) -> Vec<(u32, u32)> {
        let last = (1_i64 << ZOOM) - 1;
        let (cx, cy) = (self.x.floor() as i64, self.y.floor() as i64);
        (cy - 1..=cy + 1)
            .filter(|y| (0..=last).contains(y))
            .flat_map(|y| (cx - 1..=cx + 1).map(move |x| (x.rem_euclid(last + 1) as u32, y as u32)))
            .collect()
    }

    /// 타일 안의 점 → 고른 곳에서의 미터.
    fn place(&self, tile: (u32, u32), extent: f64, p: (i32, i32)) -> Pt {
        let n = f64::from(1_u32 << ZOOM);
        let mut dx = f64::from(tile.0) + f64::from(p.0) / extent - self.x;
        // 날짜 변경선을 걸친 동네.
        if dx > n / 2.0 {
            dx -= n;
        } else if dx < -n / 2.0 {
            dx += n;
        }
        let dy = f64::from(tile.1) + f64::from(p.1) / extent - self.y;
        (dx * self.size, dy * self.size)
    }

    /// 어느 쪽으로든 자료가 있는 거리(m).
    fn reach(&self) -> f64 {
        let edge = |v: f64| 1.0 + v.fract().min(1.0 - v.fract());
        edge(self.x).min(edge(self.y)) * self.size
    }
}

/// 길의 등급 — 0 이 가장 넓다. 걷는 길 · 공사 중인 길 · 땅속 길은 그리지 않는다.
fn road_class(tags: &HashMap<String, String>) -> Option<u8> {
    if tags.get("brunnel").is_some_and(|b| b == "tunnel") {
        return None;
    }
    Some(match tags.get("class")?.as_str() {
        "motorway" | "trunk" => 0,
        "primary" | "secondary" => 1,
        "tertiary" => 2,
        "minor" | "busway" => 3,
        "rail" | "transit" => 4,
        "pier" => 5,
        _ => return None,
    })
}

/// 길의 반 너비(m) — 집터가 길을 덮지 않게.
fn half_width(class: u8) -> f64 {
    match class {
        0 => 14.0,
        1 => 11.0,
        2 => 8.0,
        _ => 5.0,
    }
}

fn is_green(layer: &str, tags: &HashMap<String, String>) -> bool {
    let class = tags.get("class").map(String::as_str).unwrap_or("");
    match layer {
        "park" => true,
        "landcover" => matches!(class, "grass" | "wood" | "wetland"),
        "landuse" => matches!(class, "pitch" | "cemetery" | "park"),
        _ => false,
    }
}

fn deci(v: f64) -> i32 {
    (v * 10.0).round() as i32
}

/// 첫 점, 그다음은 앞 점과의 차이 — 0.1m 단위. 큰 수가 되풀이되지 않아 보내고 담는 글이 절반이 된다.
fn pack(pts: &[Pt]) -> Vec<i32> {
    let (mut x, mut y) = (0, 0);
    pts.iter()
        .flat_map(|p| {
            let (nx, ny) = (deci(p.0), deci(p.1));
            let step = [nx - x, ny - y];
            (x, y) = (nx, ny);
            step
        })
        .collect()
}

struct Sheet {
    buildings: Vec<(f64, Vec<Pt>)>,
    roads: Vec<(u8, Vec<Pt>)>,
    water: Vec<Vec<Vec<Pt>>>,
    green: Vec<Vec<Vec<Pt>>>,
    names: Vec<RegionName>,
}

/// 타일들을 한 장으로. `want` 채보다 건물이 적으면 길가 빈 땅에 집을 지어 채운다. `keep` 채까지만 남긴다.
pub fn assemble(
    place: &str,
    center: Center,
    tiles: Vec<((u32, u32), Vec<Layer>)>,
    want: usize,
    keep: usize,
) -> Region {
    let mut sheet = Sheet {
        buildings: Vec::new(),
        roads: Vec::new(),
        water: Vec::new(),
        green: Vec::new(),
        names: Vec::new(),
    };
    for (tile, layers) in tiles {
        for layer in layers {
            for f in &layer.features {
                sheet.add(
                    &layer.name,
                    f,
                    |p| center.place(tile, layer.extent, p),
                    |p| {
                        let e = layer.extent as i32;
                        (0..e).contains(&p.0) && (0..e).contains(&p.1)
                    },
                );
            }
        }
    }
    sheet.finish(place, center.reach(), want, keep)
}

impl Sheet {
    fn add(
        &mut self,
        layer: &str,
        f: &Feature,
        at: impl Fn((i32, i32)) -> Pt,
        own: impl Fn((i32, i32)) -> bool,
    ) {
        let rings = || -> Vec<Vec<Pt>> {
            f.parts
                .iter()
                .filter(|r| r.len() > 2)
                .map(|r| r.iter().map(|p| at(*p)).collect())
                .collect()
        };
        match (layer, f.shape) {
            ("building", Shape::Polygon) => {
                for part in f.parts.iter().filter(|r| r.len() > 2) {
                    // 타일은 가장자리를 조금 넘겨 싣는다 — 가운데가 이 타일에 있는 건물만 세어 두 번 서지 않게.
                    let n = part.len() as i64;
                    let (sx, sy) = part.iter().fold((0_i64, 0_i64), |s, p| {
                        (s.0 + i64::from(p.0), s.1 + i64::from(p.1))
                    });
                    if !own(((sx / n) as i32, (sy / n) as i32)) {
                        continue;
                    }
                    let ring: Vec<Pt> = part.iter().map(|p| at(*p)).collect();
                    let area = signed_area(&ring); // 안마당(구멍)은 음수다.
                    if area >= 20.0 {
                        let slim = simplify_ring(&ring, 0.8);
                        self.buildings.push((dist(middle(&slim), (0.0, 0.0)), slim));
                    }
                }
            }
            ("water", Shape::Polygon) => {
                let pool = f.tags.get("class").is_some_and(|c| c == "swimming_pool");
                self.area(rings(), if pool { f64::MAX } else { 400.0 }, true);
            }
            ("landcover" | "landuse" | "park", Shape::Polygon) if is_green(layer, &f.tags) => {
                self.area(rings(), 300.0, false);
            }
            ("transportation", Shape::Line) => {
                if let Some(class) = road_class(&f.tags) {
                    let lines = f
                        .parts
                        .iter()
                        .map(|l| l.iter().map(|p| at(*p)).collect::<Vec<Pt>>());
                    self.roads.extend(lines.map(|l| (class, simplify(&l, 1.2))));
                }
            }
            ("transportation_name" | "waterway", Shape::Line) => {
                let class = f.tags.get("class").map(String::as_str).unwrap_or("");
                let kind = match (layer, class) {
                    ("waterway", "river" | "canal") => 0,
                    ("transportation_name", "motorway" | "trunk" | "primary" | "secondary") => 1,
                    _ => return,
                };
                for line in &f.parts {
                    let line: Vec<Pt> = line.iter().map(|p| at(*p)).collect();
                    self.name_line(kind, &f.tags, &line);
                }
            }
            ("place" | "poi", Shape::Point) => {
                let class = f.tags.get("class").map(String::as_str).unwrap_or("");
                let kind = match (layer, class) {
                    ("poi", "park") => 2,
                    (
                        "place",
                        "suburb" | "quarter" | "neighbourhood" | "village" | "town" | "island",
                    ) => 3,
                    _ => return,
                };
                if let Some(&p) = f.parts.first().and_then(|p| p.first()) {
                    if own(p) {
                        self.name(kind, &f.tags, at(p), 0.0);
                    }
                }
            }
            _ => {}
        }
    }

    fn area(&mut self, rings: Vec<Vec<Pt>>, least: f64, water: bool) {
        // 한 도형에 바깥 고리 여럿이 묶여 온다 — 바깥 고리마다 그 뒤의 구멍들과 함께 한 덩어리.
        let mut group: Vec<Vec<Pt>> = Vec::new();
        let mut groups: Vec<Vec<Vec<Pt>>> = Vec::new();
        for ring in rings {
            let area = signed_area(&ring);
            if area > 0.0 && !group.is_empty() {
                groups.push(std::mem::take(&mut group));
            }
            group.push(ring);
        }
        groups.push(group);
        let into = if water {
            &mut self.water
        } else {
            &mut self.green
        };
        for g in groups {
            if g.first().is_some_and(|outer| signed_area(outer) >= least) {
                into.push(
                    g.iter()
                        .map(|r| simplify_ring(r, 1.5))
                        .filter(|r| r.len() > 2)
                        .collect(),
                );
            }
        }
    }

    fn name(&mut self, kind: u8, tags: &HashMap<String, String>, at: Pt, angle: f64) {
        let Some(name) = tags.get("name").filter(|n| !n.trim().is_empty()) else {
            return;
        };
        // 같은 이름이 타일마다 · 갈래마다 되풀이된다 — 가까운 것은 하나만.
        let apart = if kind == 1 { 900.0 } else { 1_200.0 };
        let seen = self.names.iter().any(|n| {
            n.name == *name && dist((f64::from(n.x) / 10.0, f64::from(n.y) / 10.0), at) < apart
        });
        if seen || name.chars().count() > 24 {
            return;
        }
        self.names.push(RegionName {
            kind,
            name: name.clone(),
            name_en: tags.get("name:en").filter(|n| !n.is_empty()).cloned(),
            x: deci(at.0),
            y: deci(at.1),
            angle: angle.round() as i32,
        });
    }

    /// 선의 이름은 선의 한가운데에, 선을 따라 눕힌다 — 글자가 거꾸로 서지 않는 쪽으로.
    fn name_line(&mut self, kind: u8, tags: &HashMap<String, String>, line: &[Pt]) {
        let total: f64 = line.windows(2).map(|p| dist(p[0], p[1])).sum();
        if total < 120.0 {
            return;
        }
        let along = |want: f64| {
            let mut left = want;
            for p in line.windows(2) {
                let len = dist(p[0], p[1]);
                if left <= len && len > 0.0 {
                    let t = left / len;
                    return (
                        p[0].0 + (p[1].0 - p[0].0) * t,
                        p[0].1 + (p[1].1 - p[0].1) * t,
                    );
                }
                left -= len;
            }
            line[line.len() - 1]
        };
        let (a, b) = (
            along((total / 2.0 - 50.0).max(0.0)),
            along(total / 2.0 + 50.0),
        );
        let mut angle = (b.1 - a.1).atan2(b.0 - a.0).to_degrees();
        if angle > 90.0 {
            angle -= 180.0;
        } else if angle < -90.0 {
            angle += 180.0;
        }
        self.name(kind, tags, along(total / 2.0), angle);
    }

    fn finish(mut self, place: &str, reach: f64, want: usize, keep: usize) -> Region {
        self.buildings.sort_by(|a, b| a.0.total_cmp(&b.0));
        if self.buildings.len() < want {
            let lots = self.lots(reach, want - self.buildings.len());
            self.buildings
                .extend(lots.into_iter().map(|l| (dist(middle(&l), (0.0, 0.0)), l)));
            self.buildings.sort_by(|a, b| a.0.total_cmp(&b.0));
        }
        self.buildings.truncate(keep);
        let area = |groups: Vec<Vec<Vec<Pt>>>| -> Vec<RegionArea> {
            groups
                .into_iter()
                .map(|g| RegionArea {
                    rings: g.iter().map(|r| pack(r)).collect(),
                })
                .collect()
        };
        Region {
            place: place.to_string(),
            chosen: true,
            reach: deci(reach),
            buildings: self.buildings.iter().map(|(_, r)| pack(r)).collect(),
            roads: self
                .roads
                .iter()
                .filter(|(_, l)| l.len() > 1)
                .map(|(class, l)| RegionRoad {
                    class: *class,
                    line: pack(l),
                })
                .collect(),
            water: area(self.water),
            green: area(self.green),
            names: self.names,
        }
    }

    fn lots(&self, reach: f64, want: usize) -> Vec<Vec<Pt>> {
        let half = reach.min(2_600.0);
        let mut ground = Ground::new(half);
        for (class, road) in self.roads.iter().filter(|(c, _)| *c < 5) {
            ground.take_line(road, half_width(*class));
        }
        for (_, ring) in &self.buildings {
            ground.take_area(std::slice::from_ref(ring));
        }
        for rings in self.water.iter().chain(&self.green) {
            ground.take_area(rings);
        }
        let streets: Vec<Vec<Pt>> = self
            .roads
            .iter()
            .filter(|(c, _)| matches!(c, 1..=3))
            .map(|(_, l)| l.clone())
            .collect();
        lots_along(&streets, &mut ground, 7.0, want)
    }
}

#[cfg(test)]
#[path = "build_tests.rs"]
mod tests;
