//! 바깥 날씨 — 설정에서 켠 사람에게만 (2026-12-06 사용자 결정, 계획 `sky-redesign-20261206` #weather-opt-in).
//!
//! **앱이 스스로 기기 밖에 닿는 둘째 자리다**(첫째는 업데이트 확인). 그래서 좁게 둔다:
//!
//! - 기본은 꺼짐이다. 설정 `weather` 가 정확히 `on` 일 때만 나간다 — 꺼져 있으면 이 명령은 네트워크를 만지지 않고
//!   `None` 을 돌려준다. 화면이 묻지 않는 것으로 막지 않고 **여기서** 막는다.
//! - 목적지는 하나로 박혀 있다: `api.open-meteo.com` (열쇠 · 계정이 없는 공개 날씨 API).
//! - 나가는 것은 사용자가 설정에서 고른 곳의 위도 · 경도뿐이다(소수 둘째 자리로 깎는다, 약 1km). OS 의 위치
//!   권한은 쓰지 않는다. 일지 · 계획 · 코드 · 프로젝트 이름은 실리지 않는다.
//! - 리다이렉트를 따라가지 않고 8초 안에 답이 없으면 그만둔다. 실패는 화면에서 「날씨 없음」 일 뿐이다.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::State;

use crate::db::Db;

/// `"on"` 일 때만 켜짐 — 그 밖의 값 · 없음은 꺼짐이다 (`keep_awake::enabled_from` 과 같은 규칙).
pub const KEY: &str = "weather";
/// 고른 곳 — `이름|위도|경도`.
pub const PLACE_KEY: &str = "weather_place";

const ENDPOINT: &str = "https://api.open-meteo.com/v1/forecast";
const TIMEOUT: Duration = Duration::from_secs(8);
/// 응답 본문의 상한 — 실제 답은 1KB 남짓이다. 넘으면 읽다 말고 그만둔다.
const MAX_BODY: usize = 64 * 1024;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, specta::Type)]
pub struct WeatherNow {
    /// 설정에서 고른 곳의 이름 (서버에 보내지 않는다).
    pub place: String,
    pub temperature_c: f64,
    /// WMO 날씨 코드 (0 맑음 · 1~3 구름 · 45/48 안개 · 51~67 비 · 71~77 눈 · 80~82 소나기 · 95~ 뇌우).
    pub code: u32,
    pub is_day: bool,
    pub high_c: Option<f64>,
    pub low_c: Option<f64>,
}

pub fn enabled_from(raw: Option<&str>) -> bool {
    raw.map(str::trim) == Some("on")
}

/// `이름|위도|경도` → (이름, 위도, 경도). 범위를 벗어나거나 숫자가 아니면 없음. 좌표는 소수 둘째 자리로 깎는다.
pub fn parse_place(raw: &str) -> Option<(String, f64, f64)> {
    let mut parts = raw.split('|');
    let name = parts.next()?.trim();
    let lat: f64 = parts.next()?.trim().parse().ok()?;
    let lon: f64 = parts.next()?.trim().parse().ok()?;
    if parts.next().is_some() || name.is_empty() || name.chars().count() > 40 {
        return None;
    }
    if !lat.is_finite()
        || !lon.is_finite()
        || !(-90.0..=90.0).contains(&lat)
        || !(-180.0..=180.0).contains(&lon)
    {
        return None;
    }
    let round = |v: f64| (v * 100.0).round() / 100.0;
    Some((name.to_string(), round(lat), round(lon)))
}

fn request_url(lat: f64, lon: f64) -> String {
    format!(
        "{ENDPOINT}?latitude={lat:.2}&longitude={lon:.2}&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto"
    )
}

#[derive(Deserialize)]
struct ApiCurrent {
    temperature_2m: f64,
    weather_code: u32,
    #[serde(default)]
    is_day: u8,
}

/// 하루 값은 덤이다 — 칸이 없어도, `null` 이어도 지금 날씨는 읽는다(`default` 는 없는 칸만 받아서 `Option` 으로).
#[derive(Deserialize, Default)]
struct ApiDaily {
    #[serde(default)]
    temperature_2m_max: Option<Vec<Option<f64>>>,
    #[serde(default)]
    temperature_2m_min: Option<Vec<Option<f64>>>,
}

#[derive(Deserialize)]
struct ApiBody {
    current: ApiCurrent,
    #[serde(default)]
    daily: Option<ApiDaily>,
}

fn read_body(place: String, body: &str) -> Result<WeatherNow, String> {
    let api: ApiBody =
        serde_json::from_str(body).map_err(|e| format!("날씨 응답을 읽지 못했어요: {e}"))?;
    let daily = api.daily.unwrap_or_default();
    let first = |v: Option<Vec<Option<f64>>>| v.unwrap_or_default().first().copied().flatten();
    Ok(WeatherNow {
        place,
        temperature_c: api.current.temperature_2m,
        code: api.current.weather_code,
        is_day: api.current.is_day != 0,
        high_c: first(daily.temperature_2m_max),
        low_c: first(daily.temperature_2m_min),
    })
}

/// 본문 조각을 붙인다 — [`MAX_BODY`] 를 넘기는 조각은 붙이지 않고 거절한다.
fn push_capped(body: &mut Vec<u8>, chunk: &[u8]) -> Result<(), String> {
    if body.len() + chunk.len() > MAX_BODY {
        return Err("날씨 응답이 너무 커요".to_string());
    }
    body.extend_from_slice(chunk);
    Ok(())
}

/// 지금 날씨 — 꺼져 있거나 곳을 고르지 않았으면 네트워크를 만지지 않고 `None`.
#[tauri::command]
#[specta::specta]
pub async fn weather_now(db: State<'_, Db>) -> Result<Option<WeatherNow>, String> {
    let on = db
        .settings_get(KEY.to_string())
        .await
        .map_err(|e| e.to_string())?;
    if !enabled_from(on.as_deref()) {
        return Ok(None);
    }
    let place = db
        .settings_get(PLACE_KEY.to_string())
        .await
        .map_err(|e| e.to_string())?;
    let Some((name, lat, lon)) = place.as_deref().and_then(parse_place) else {
        return Ok(None);
    };
    // 업데이터와 같은 TLS 바탕(rustls · ring) — 먼저 쓴 쪽이 세운다.
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    let client = reqwest::Client::builder()
        .timeout(TIMEOUT)
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| e.to_string())?;
    let mut res = client
        .get(request_url(lat, lon))
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("날씨 서버가 {} 로 답했어요", res.status().as_u16()));
    }
    let mut body = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(|e| e.to_string())? {
        push_capped(&mut body, &chunk)?;
    }
    read_body(name, &String::from_utf8_lossy(&body)).map(Some)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_exact_word_turns_it_on() {
        assert!(enabled_from(Some("on")));
        assert!(enabled_from(Some(" on ")));
        for off in [None, Some(""), Some("off"), Some("true"), Some("ON")] {
            assert!(!enabled_from(off), "{off:?}");
        }
    }

    #[test]
    fn a_place_is_a_name_and_two_bounded_numbers_rounded_to_about_a_kilometre() {
        assert_eq!(
            parse_place("서울|37.5665|126.9780"),
            Some(("서울".into(), 37.57, 126.98))
        );
        for bad in [
            "",
            "서울",
            "서울|37.5",
            "|37.5|126.9",
            "서울|91|10",
            "서울|10|181",
            "서울|x|y",
            "서울|1|2|3",
            "서울|NaN|1",
        ] {
            assert_eq!(parse_place(bad), None, "{bad}");
        }
    }

    #[test]
    fn the_request_carries_only_coordinates_to_the_one_host() {
        let url = request_url(37.57, 126.98);
        assert!(url.starts_with(
            "https://api.open-meteo.com/v1/forecast?latitude=37.57&longitude=126.98&"
        ));
        assert!(!url.contains("서울"));
    }

    #[test]
    fn reads_the_current_weather_and_tolerates_a_missing_daily_block() {
        let full = r#"{"current":{"temperature_2m":3.2,"weather_code":2,"is_day":0},"daily":{"temperature_2m_max":[6.1],"temperature_2m_min":[-1.4]}}"#;
        let now = read_body("서울".into(), full).unwrap();
        assert_eq!(
            (
                now.temperature_c,
                now.code,
                now.is_day,
                now.high_c,
                now.low_c
            ),
            (3.2, 2, false, Some(6.1), Some(-1.4))
        );
        let bare = r#"{"current":{"temperature_2m":10.0,"weather_code":0,"is_day":1}}"#;
        let now = read_body("x".into(), bare).unwrap();
        assert_eq!((now.is_day, now.high_c), (true, None));
        assert!(read_body("x".into(), "{}").is_err());
    }

    /// 하루 값이 `null` 로 와도(칸째로든, 배열만이든) 지금 날씨는 읽는다 — 최고 · 최저만 비운다.
    #[test]
    fn a_null_daily_block_still_reads_the_current_weather() {
        for body in [
            r#"{"current":{"temperature_2m":1.5,"weather_code":3,"is_day":1},"daily":null}"#,
            r#"{"current":{"temperature_2m":1.5,"weather_code":3,"is_day":1},"daily":{"temperature_2m_max":null,"temperature_2m_min":[null]}}"#,
        ] {
            let now = read_body("x".into(), body).unwrap();
            assert_eq!(
                (now.temperature_c, now.code, now.high_c, now.low_c),
                (1.5, 3, None, None),
                "{body}"
            );
        }
    }

    /// 본문은 상한까지만 모은다 — 넘기는 조각에서 거절하고 그 조각은 붙이지 않는다.
    #[test]
    fn the_body_stops_at_the_cap() {
        let mut body = Vec::new();
        assert!(push_capped(&mut body, &vec![b'x'; MAX_BODY]).is_ok());
        assert!(push_capped(&mut body, b"").is_ok());
        assert!(push_capped(&mut body, b"y").is_err());
        assert_eq!(body.len(), MAX_BODY);
    }
}
