/**
 * 바깥 날씨는 켠 사람에게만 (12-06 사용자 결정). 꺼져 있으면 화면이 날씨를 묻지도 않고, 기본값은 꺼짐이다.
 * 곳은 앱에 든 목록에서 고르고, 설정에는 백엔드가 읽는 모양(`이름|위도|경도`)으로 적힌다.
 */
import { describe, expect, it } from "vitest";

import { placeOf, placeSetting, weatherWord, WEATHER_PLACES } from "@/features/today/weatherModel";
import { en } from "@/i18n/en";
import { ko } from "@/i18n/ko";
import { DEFAULTS, entriesToSettings } from "@/lib/settings";

describe("weather is off until someone turns it on", () => {
  it("defaults to off with no place", () => {
    expect(DEFAULTS.weather).toBe("off");
    expect(DEFAULTS.weatherPlace).toBe("");
  });

  it("reads only the exact word as on", () => {
    expect(entriesToSettings([["weather", "on"]]).weather).toBe("on");
    for (const raw of ["", "true", "ON", "1"]) expect(entriesToSettings([["weather", raw]]).weather, raw).toBe("off");
  });
});

describe("weather places", () => {
  it("writes name, latitude and longitude, and finds the place again in either language", () => {
    const seoul = WEATHER_PLACES[0];
    expect(placeSetting(seoul, ko["weather.place.seoul"])).toBe(`${ko["weather.place.seoul"]}|37.57|126.98`);
    expect(placeOf(placeSetting(seoul, en["weather.place.seoul"]))).toBe(seoul);
    expect(placeOf("")).toBeNull();
  });

  it("names every place in both languages", () => {
    for (const p of WEATHER_PLACES) {
      const key = `weather.place.${p.id}`;
      expect((ko as Record<string, string>)[key], key).toBeTruthy();
      expect((en as Record<string, string>)[key], key).toBeTruthy();
    }
  });

  it("keeps every coordinate inside the range the backend accepts, at two decimals", () => {
    for (const p of WEATHER_PLACES) {
      expect(Math.abs(p.lat), p.id).toBeLessThanOrEqual(90);
      expect(Math.abs(p.lon), p.id).toBeLessThanOrEqual(180);
      expect(Number(p.lat.toFixed(2)), p.id).toBe(p.lat);
      expect(Number(p.lon.toFixed(2)), p.id).toBe(p.lon);
    }
  });
});

describe("weather words", () => {
  it("maps WMO codes to six words", () => {
    expect([0, 2, 45, 61, 73, 81, 95, 999].map(weatherWord)).toEqual(["clear", "cloudy", "fog", "rain", "snow", "rain", "storm", "storm"]);
  });
});
