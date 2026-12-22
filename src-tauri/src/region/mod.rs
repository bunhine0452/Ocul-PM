//! 프로젝트가 서는 **실제 동네** (12-22 사용자 결정, 계획 `project-map-20261222` #region).
//!
//! 지도의 길 · 강 · 공원 · 건물은 지어낸 것이 아니라 사용자가 고른 곳의 것이다. 자료는 OpenStreetMap(ODbL)이고,
//! OpenFreeMap 이 나눠 주는 벡터 타일로 받는다. 한 번 받으면 앱 데이터 폴더에 담고 다시 묻지 않는다.
//!
//! **앱이 스스로 기기 밖에 닿는 셋째 자리다.** 그래서 좁게 둔다:
//!
//! - 사용자가 동네를 **찾기 · 고르기를 누를 때만** 나간다. 누르기 전에는 앱에 든 동네(서울 성수동)가 선다.
//! - 목적지는 둘로 박혀 있다: 이름 찾기는 `nominatim.openstreetmap.org`, 지도는 `tiles.openfreemap.org`.
//! - 나가는 것은 사용자가 친 동네 이름과, 고른 곳을 둘러싼 타일 아홉 장의 번호뿐이다. 프로젝트 이름 · 파일 ·
//!   일지는 실리지 않는다. OS 의 위치 권한은 쓰지 않는다.
//! - 리다이렉트를 따라가지 않고, 크기와 시간에 상한이 있다. 받은 바이트는 `mvt` 가 겁 많게 읽는다.

pub mod build;
pub mod mvt;
pub mod shape;

use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::app_error::AppError;

const FIND: &str = "https://nominatim.openstreetmap.org/search";
const TILES: &str = "https://tiles.openfreemap.org/planet";
/// 타일 주소가 이 앞머리가 아니면 받지 않는다 — 목록(TileJSON)이 다른 곳을 가리켜도 따라가지 않는다.
const TILES_UNDER: &str = "https://tiles.openfreemap.org/planet/";
const TIMEOUT: Duration = Duration::from_secs(25);
/// 응답 하나의 상한 — 도심 타일이 0.5MB 안팎이다.
const MAX_BODY: usize = 6 * 1024 * 1024;
/// 찾기에서 돌려주는 곳의 수.
const MAX_HITS: usize = 6;
/// 동네 하나에 남기는 건물 수의 아래 · 위.
const KEEP: (usize, usize) = (3_000, 9_000);

/// 처음부터 앱에 든 동네.
const BUILT_IN: &str = include_str!("seongsu.json");

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, specta::Type)]
pub struct Region {
    /// 사용자가 고른 이름 — 지도 구석에 선다.
    pub place: String,
    /// 사용자가 고른 곳인가 — 아니면 앱에 든 동네다.
    #[serde(default)]
    pub chosen: bool,
    /// 가운데에서 어느 쪽으로든 자료가 있는 거리 (0.1m).
    pub reach: i32,
    /// 건물마다 바깥 고리 하나, 가운데에서 가까운 것부터. 첫 점과 그다음의 차이들 (0.1m, 아래가 +y).
    pub buildings: Vec<Vec<i32>>,
    pub roads: Vec<RegionRoad>,
    pub water: Vec<RegionArea>,
    pub green: Vec<RegionArea>,
    pub names: Vec<RegionName>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, specta::Type)]
pub struct RegionRoad {
    /// 0 간선 · 1 큰길 · 2 중간 길 · 3 골목 · 4 철길 · 5 선창.
    pub class: u8,
    pub line: Vec<i32>,
}

/// 물이나 풀밭 한 덩어리 — 바깥 고리와 구멍들 (짝홀 채우기).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, specta::Type)]
pub struct RegionArea {
    pub rings: Vec<Vec<i32>>,
}

/// 실제 지명 하나.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, specta::Type)]
pub struct RegionName {
    /// 0 강 · 1 큰길 · 2 공원 · 3 동네.
    pub kind: u8,
    pub name: String,
    pub name_en: Option<String>,
    pub x: i32,
    pub y: i32,
    /// 눕히는 각도(도) — 강과 길만.
    pub angle: i32,
}

/// 찾은 곳 하나. 화면이 그대로 되돌려 고른다.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, specta::Type)]
pub struct PlaceHit {
    pub name: String,
    /// 어디의 그 이름인지 — 「성동구, 서울특별시」.
    pub detail: String,
    pub lat: f64,
    pub lon: f64,
}

pub fn built_in() -> Result<Region, AppError> {
    serde_json::from_str(BUILT_IN).map_err(|e| AppError::new("map_region_broken", e.to_string()))
}

fn file_of(data_dir: &Path, project_id: u32) -> PathBuf {
    data_dir.join("regions").join(format!("{project_id}.json"))
}

/// 이 프로젝트의 동네 — 고른 적이 없거나 못 읽으면 앱에 든 동네.
pub fn load(data_dir: &Path, project_id: u32) -> Result<Region, AppError> {
    std::fs::read_to_string(file_of(data_dir, project_id))
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .map_or_else(built_in, Ok)
}

pub fn save(data_dir: &Path, project_id: u32, region: &Region) -> Result<(), AppError> {
    let path = file_of(data_dir, project_id);
    let io = |e: std::io::Error| AppError::new("map_region_save", e.to_string());
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(io)?;
    }
    let text = serde_json::to_string(region)
        .map_err(|e| AppError::new("map_region_save", e.to_string()))?;
    crate::oculpm::atomic_io::write_atomic(&path, text.as_bytes())
        .map_err(|e| AppError::new("map_region_save", e.to_string()))
}

/// 지운 프로젝트의 동네 — 같은 번호가 다시 쓰여도 남의 동네가 서지 않게.
pub fn forget(data_dir: &Path, project_id: u32) {
    let _ = std::fs::remove_file(file_of(data_dir, project_id));
}

fn client() -> Result<reqwest::Client, AppError> {
    // 업데이터와 같은 TLS 바탕(rustls · ring) — 먼저 쓴 쪽이 세운다.
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    reqwest::Client::builder()
        .timeout(TIMEOUT)
        .redirect(reqwest::redirect::Policy::none())
        // 두 서버 모두 어느 앱인지 밝히기를 바란다 — 앱 이름과 판만, 사람이나 기기를 가리키는 것은 없다.
        .user_agent(concat!(
            "Ocul/",
            env!("CARGO_PKG_VERSION"),
            " (+https://oculpm.com)"
        ))
        .build()
        .map_err(|e| AppError::new("map_offline", e.to_string()))
}

async fn fetch(client: &reqwest::Client, url: reqwest::Url) -> Result<Vec<u8>, AppError> {
    let mut res = client
        .get(url)
        .send()
        .await
        .map_err(|e| AppError::new("map_offline", e.without_url().to_string()))?;
    if !res.status().is_success() {
        return Err(AppError::new(
            "map_server",
            res.status().as_u16().to_string(),
        ));
    }
    let mut body = Vec::new();
    while let Some(chunk) = res
        .chunk()
        .await
        .map_err(|e| AppError::new("map_offline", e.without_url().to_string()))?
    {
        if body.len() + chunk.len() > MAX_BODY {
            return Err(AppError::new("map_server", "response too large"));
        }
        body.extend_from_slice(&chunk);
    }
    Ok(body)
}

fn find_url(query: &str, lang: &str) -> Result<reqwest::Url, AppError> {
    let lang = if lang == "en" { "en" } else { "ko" };
    reqwest::Url::parse_with_params(
        FIND,
        &[
            ("q", query),
            ("format", "jsonv2"),
            ("limit", "14"),
            ("accept-language", lang),
        ],
    )
    .map_err(|e| AppError::new("map_server", e.to_string()))
}

#[derive(Deserialize)]
struct Found {
    #[serde(default)]
    name: String,
    #[serde(default)]
    display_name: String,
    #[serde(default)]
    category: String,
    lat: String,
    lon: String,
}

/// 동네 · 공원 · 역이 앞, 가게와 길은 뒤. 같은 자리의 같은 이름은 하나만.
fn hits_from(body: &[u8]) -> Result<Vec<PlaceHit>, AppError> {
    let found: Vec<Found> =
        serde_json::from_slice(body).map_err(|e| AppError::new("map_server", e.to_string()))?;
    let weight = |f: &Found| match f.category.as_str() {
        "place" | "boundary" | "natural" | "leisure" | "tourism" => 0,
        "railway" => 1,
        _ => 2,
    };
    let mut ranked: Vec<&Found> = found.iter().collect();
    ranked.sort_by_key(|f| weight(f)); // 같은 무게 안에서는 서버의 차례 그대로.
    let mut out: Vec<PlaceHit> = Vec::new();
    for f in ranked {
        let (Ok(lat), Ok(lon)) = (f.lat.parse::<f64>(), f.lon.parse::<f64>()) else {
            continue;
        };
        let name = if f.name.trim().is_empty() {
            f.display_name.split(',').next().unwrap_or("").trim()
        } else {
            f.name.trim()
        };
        let near =
            |h: &PlaceHit| h.name == name && (h.lat - lat).abs() + (h.lon - lon).abs() < 0.01;
        if name.is_empty() || out.iter().any(near) {
            continue;
        }
        out.push(PlaceHit {
            name: name.to_string(),
            detail: detail_of(&f.display_name, name),
            lat,
            lon,
        });
        if out.len() == MAX_HITS {
            break;
        }
    }
    Ok(out)
}

/// 「성수동2가, 성수2가1동, 성동구, 서울특별시, 04784, 대한민국」 에서 이름과 우편번호를 뺀 나머지.
fn detail_of(display: &str, name: &str) -> String {
    display
        .split(',')
        .map(str::trim)
        .filter(|p| {
            !p.is_empty() && *p != name && !p.chars().all(|c| c.is_ascii_digit() || c == '-')
        })
        .collect::<Vec<_>>()
        .join(", ")
}

/// 이름으로 곳을 찾는다 — 사용자가 「찾기」 를 누를 때마다 한 번.
pub async fn find(query: &str, lang: &str) -> Result<Vec<PlaceHit>, AppError> {
    let query = query.trim();
    if query.is_empty() || query.chars().count() > 80 {
        return Ok(Vec::new());
    }
    hits_from(&fetch(&client()?, find_url(query, lang)?).await?)
}

#[derive(Deserialize)]
struct TileJson {
    tiles: Vec<String>,
}

fn tile_url(template: &str, (x, y): (u32, u32)) -> Result<reqwest::Url, AppError> {
    if !template.starts_with(TILES_UNDER) {
        return Err(AppError::new("map_server", "unexpected tile address"));
    }
    let url = template
        .replace("{z}", &build::ZOOM.to_string())
        .replace("{x}", &x.to_string())
        .replace("{y}", &y.to_string());
    reqwest::Url::parse(&url).map_err(|e| AppError::new("map_server", e.to_string()))
}

/// 고른 곳의 지도를 받아 한 장으로 만든다. `seats` 는 파일이 들어갈 건물 수.
pub async fn draw(place: &PlaceHit, seats: u32) -> Result<Region, AppError> {
    let on_earth = (-85.0..=85.0).contains(&place.lat) && (-180.0..=180.0).contains(&place.lon);
    let name = place.name.trim();
    if !on_earth || name.is_empty() || name.chars().count() > 80 {
        return Err(AppError::code("map_place_invalid"));
    }
    let client = client()?;
    let list: TileJson = serde_json::from_slice(
        &fetch(
            &client,
            reqwest::Url::parse(TILES).map_err(|e| AppError::new("map_server", e.to_string()))?,
        )
        .await?,
    )
    .map_err(|e| AppError::new("map_server", e.to_string()))?;
    let template = list
        .tiles
        .first()
        .ok_or_else(|| AppError::new("map_server", "no tile address"))?;
    let center = build::Center::at(place.lat, place.lon);
    let numbers = center.tiles();
    let bodies = futures::future::try_join_all(numbers.iter().map(|n| {
        let url = tile_url(template, *n);
        let client = &client;
        async move { fetch(client, url?).await }
    }))
    .await?;
    let name = name.to_string();
    let seats = (seats as usize).min(KEEP.1);
    tauri::async_runtime::spawn_blocking(move || {
        compose(&name, center, numbers.into_iter().zip(bodies), seats)
    })
    .await
    .map_err(|e| AppError::new("map_server", e.to_string()))?
}

/// 받은 바이트들 → 지도 한 장.
fn compose(
    name: &str,
    center: build::Center,
    tiles: impl Iterator<Item = ((u32, u32), Vec<u8>)>,
    seats: usize,
) -> Result<Region, AppError> {
    let layers = tiles
        .map(|(n, body)| {
            mvt::read(&body, build::LAYERS)
                .map(|l| (n, l))
                .ok_or_else(|| AppError::new("map_server", "unreadable tile"))
        })
        .collect::<Result<Vec<_>, _>>()?;
    let keep = (seats * 5 / 2).clamp(KEEP.0, KEEP.1);
    let region = build::assemble(name, center, layers, seats, keep);
    // 바다 한가운데처럼 길도 건물도 없는 곳 — 파일이 설 자리가 없다.
    if region.buildings.len() < seats.min(50) {
        return Err(AppError::code("map_place_empty"));
    }
    Ok(region)
}

#[cfg(test)]
#[path = "tests.rs"]
mod tests;
