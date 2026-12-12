/**
 * 설정 · 앱의 한 줄 — 바깥 날씨 (12-06 사용자 결정: 「설정에서 끈 상태로 있고 유저가 키면 활성화」).
 *
 * 켜면 오늘 화면 구석에 지금 날씨 한 줄이 선다. **앱이 스스로 기기 밖에 닿는 자리**라 기본은 꺼짐이고, 무엇이
 * 나가는지를 그 줄에 적는다(고른 곳의 위도 · 경도). 곳은 앱에 든 목록에서 고른다 — OS 의 위치 권한을 쓰지 않는다.
 * 곳을 고르지 않고 켜면 목록의 첫 곳이 들어간다.
 */
import { useSettings } from "@/contexts/SettingsContext";
import { useT, type I18nKey } from "@/i18n";
import { WEATHER_PLACES, placeOf, placeSetting } from "@/features/today/weatherModel";
import { useSaveSetting } from "./saveSetting";
import { PrefsRow } from "./prefsUi";

export function WeatherRow() {
  const { t } = useT();
  const { settings, loaded, ready } = useSettings();
  const save = useSaveSetting();
  const on = settings.weather === "on";
  const place = placeOf(settings.weatherPlace) ?? WEATHER_PLACES[0];
  const nameOf = (id: string) => t(`weather.place.${id}` as I18nKey);

  const toggle = () => {
    if (!on && !placeOf(settings.weatherPlace)) save("weatherPlace", placeSetting(place, nameOf(place.id)));
    save("weather", on ? "off" : "on");
  };

  let body;
  if (!loaded) body = <span className="prefs-dim">{t("prefs.checking")}</span>;
  else if (!ready) body = <span className="prefs-dim">{t("prefs.unknown")}</span>;
  else if (!on) body = <span className="prefs-dim">{t("prefs.weather.off")}</span>;
  else
    body = (
      <label className="prefs-dim prefs-weather">
        {t("prefs.weather.place")}{" "}
        <select
          className="prefs-weather-select"
          value={place.id}
          onChange={(e) => {
            const next = WEATHER_PLACES.find((p) => p.id === e.target.value);
            if (next) save("weatherPlace", placeSetting(next, nameOf(next.id)));
          }}
        >
          {WEATHER_PLACES.map((p) => (
            <option key={p.id} value={p.id}>
              {nameOf(p.id)}
            </option>
          ))}
        </select>
      </label>
    );

  return (
    <PrefsRow
      label={t("prefs.weather.label")}
      meta={t("prefs.weather.meta")}
      actions={
        ready ? (
          <button type="button" className="btn ghost quiet" onClick={toggle}>
            {on ? t("prefs.weather.turnOff") : t("prefs.weather.turnOn")}
          </button>
        ) : undefined
      }
    >
      {body}
    </PrefsRow>
  );
}
