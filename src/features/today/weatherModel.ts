/**
 * 바깥 날씨의 고를 곳과 날씨 낱말 (12-06). 곳은 앱에 든 목록에서 고른다 — 곳 이름을 좌표로 바꾸려고 바깥에 묻지 않는다.
 * 서버로 나가는 것은 좌표뿐이다(`src-tauri/src/weather.rs`).
 */

export interface WeatherPlace {
  /** 사전의 열쇠 — `weather.place.<id>`. */
  id: string;
  lat: number;
  lon: number;
}

export const WEATHER_PLACES: readonly WeatherPlace[] = [
  { id: "seoul", lat: 37.57, lon: 126.98 },
  { id: "incheon", lat: 37.46, lon: 126.71 },
  { id: "suwon", lat: 37.26, lon: 127.03 },
  { id: "daejeon", lat: 36.35, lon: 127.38 },
  { id: "daegu", lat: 35.87, lon: 128.6 },
  { id: "gwangju", lat: 35.16, lon: 126.85 },
  { id: "busan", lat: 35.18, lon: 129.08 },
  { id: "ulsan", lat: 35.54, lon: 129.31 },
  { id: "jeju", lat: 33.5, lon: 126.53 },
  { id: "tokyo", lat: 35.68, lon: 139.69 },
  { id: "singapore", lat: 1.35, lon: 103.82 },
  { id: "bengaluru", lat: 12.97, lon: 77.59 },
  { id: "berlin", lat: 52.52, lon: 13.4 },
  { id: "london", lat: 51.51, lon: -0.13 },
  { id: "new-york", lat: 40.71, lon: -74.01 },
  { id: "san-francisco", lat: 37.77, lon: -122.42 },
  { id: "seattle", lat: 47.61, lon: -122.33 },
  { id: "sydney", lat: -33.87, lon: 151.21 },
];

/** 설정에 적는 값 — `이름|위도|경도` (백엔드 `parse_place` 가 읽는 모양). 이름은 지금 언어의 것을 넘긴다. */
export function placeSetting(place: WeatherPlace, name: string): string {
  return `${name}|${place.lat}|${place.lon}`;
}

/** 저장된 값이 가리키는 곳 — 좌표로 찾는다(언어를 바꿔도 같은 곳이다). */
export function placeOf(setting: string): WeatherPlace | null {
  const [, lat, lon] = setting.split("|");
  return WEATHER_PLACES.find((p) => String(p.lat) === lat && String(p.lon) === lon) ?? null;
}

export type WeatherWord = "clear" | "cloudy" | "fog" | "rain" | "snow" | "storm";

/** WMO 날씨 코드 → 낱말 여섯. 모르는 코드는 구름으로 읽는다. */
export function weatherWord(code: number): WeatherWord {
  if (code === 0) return "clear";
  if (code <= 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "storm";
  if (code >= 51 && code <= 82) return "rain";
  return "cloudy";
}
