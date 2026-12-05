/**
 * 바깥 날씨 (12-06) — 설정에서 켠 사람에게만. 꺼져 있으면 백엔드가 네트워크를 만지지 않고 `null` 을 준다
 * (`src-tauri/src/weather.rs`). 못 읽은 것도 `null` 이다 — 날씨는 없어도 되는 줄이라 화면은 그냥 세우지 않는다.
 */
import { commands } from "@/lib/bindings";
import { call } from "@/api/invoke";
import type { WeatherNow } from "@/lib/bindings";

export const weatherApi = {
  now: async (): Promise<WeatherNow | null> => {
    try {
      return await call<WeatherNow | null>("weather_now", commands.weatherNow());
    } catch {
      return null;
    }
  },
};
