/**
 * 오늘 화면 하늘 아래의 바깥 날씨 한 줄 (12-06) — 설정에서 켠 사람에게만 선다.
 * 꺼져 있으면 묻지도 않는다(백엔드도 꺼진 설정에는 네트워크를 만지지 않는다). 30분마다, 그리고 곳을 바꾸면 다시 읽는다.
 * 못 읽으면 줄이 없다 — 날씨는 없어도 되는 줄이다. 하늘 그림은 이 값과 상관없이 프로젝트의 상태를 따른다.
 */
import { useEffect, useState } from "react";

import { useSettings } from "@/contexts/SettingsContext";
import { useT } from "@/i18n";
import { weatherApi } from "@/api/weather";
import type { WeatherNow } from "@/lib/bindings";
import { weatherWord } from "./weatherModel";

const REFRESH_MS = 30 * 60_000;

export function TodayWeather() {
  const { t } = useT();
  const { settings } = useSettings();
  const on = settings.weather === "on";
  const place = settings.weatherPlace;
  const [now, setNow] = useState<WeatherNow | null>(null);

  useEffect(() => {
    if (!on || !place) {
      setNow(null);
      return;
    }
    let live = true;
    const read = () =>
      weatherApi.now().then((res) => {
        if (live) setNow(res);
      });
    void read();
    const timer = window.setInterval(read, REFRESH_MS);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [on, place]);

  // 숫자가 아닌 온도(JSON 이 못 싣는 값)는 생성된 타입에서 `null` 이다 — 그런 답이면 줄을 세우지 않는다.
  if (!on || !now || now.temperature_c == null) return null;
  const line = t("today.weather.line", { place: now.place, temp: Math.round(now.temperature_c), sky: t(`today.weather.${weatherWord(now.code)}`) });
  const { high_c: high, low_c: low } = now;
  const range = high != null && low != null ? t("today.weather.range", { high: Math.round(high), low: Math.round(low) }) : "";
  return (
    <p className="tdy-weather">
      <b>{line}</b>
      {range ? <span> · {range}</span> : null}
    </p>
  );
}
