/**
 * 지도 구석의 동네 이름 — 누르면 다른 동네를 찾아 고른다. 고른 곳은 이 프로젝트의 것으로 기기에 남는다.
 *
 * 바깥에 묻는 것은 「찾기」 와 고르기를 누른 때뿐이다(`src-tauri/src/region/mod.rs`). 치는 동안 묻지 않는다.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";

import { toAppError } from "@/api/invoke";
import { mapApi } from "@/api/map";
import { ChevronDown, MapPinIcon, SearchIcon } from "@/components/Icons";
import { useT } from "@/i18n";
import { tError } from "@/i18n/errors";
import type { PlaceHit, Region } from "@/lib/bindings";

export function PlacePicker({
  projectId,
  region,
  seats,
  onPicked,
}: {
  projectId: number;
  region: Region;
  /** 파일이 다 들어갈 건물 수. */
  seats: number;
  onPicked: (region: Region) => void;
}) {
  const { t, lang } = useT();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<PlaceHit[] | null>(null);
  const [busy, setBusy] = useState<"find" | PlaceHit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  /** 닫거나 다시 찾으면 늦은 답은 버린다. */
  const turn = useRef(0);

  const close = (refocus: boolean) => {
    turn.current += 1;
    setOpen(false);
    setBusy(null);
    setError(null);
    if (refocus) chip.current?.focus();
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) closeRef.current(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const attempt = async <T,>(what: "find" | PlaceHit, work: () => Promise<T>, done: (value: T) => void) => {
    const mine = ++turn.current;
    setBusy(what);
    setError(null);
    try {
      const value = await work();
      if (mine === turn.current) {
        setBusy(null);
        done(value);
      }
    } catch (e) {
      if (mine !== turn.current) return;
      setBusy(null);
      setError(tError(toAppError(e)));
    }
  };
  const find = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (busy) return;
    // 빈 칸으로 누르면 쓸 자리로 — 단추를 이유 없이 막아 두지 않는다.
    if (!q) return input.current?.focus();
    void attempt("find", () => mapApi.findPlace(q, lang), setHits);
  };
  const pick = (hit: PlaceHit) => {
    if (busy) return;
    void attempt(hit, () => mapApi.pickPlace(projectId, hit, seats), (next) => {
      onPicked(next);
      setHits(null);
      setQuery("");
      close(true);
    });
  };

  const name = region.chosen ? region.place : t("map.place.builtIn");
  return (
    <div
      className="map-place"
      ref={box}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        e.preventDefault();
        e.stopPropagation();
        close(true);
      }}
    >
      {open ? (
        <div className="map-place-pop" role="dialog" aria-label={t("map.place.title")}>
          <h2>{t("map.place.title")}</h2>
          <form onSubmit={find}>
            <label className="search-box">
              <SearchIcon size={15} aria-hidden="true" />
              <input
                ref={input}
                autoFocus
                value={query}
                maxLength={80}
                placeholder={t("map.place.placeholder")}
                aria-label={t("map.place.input")}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <button type="submit" className="btn" disabled={busy != null}>
              {busy === "find" ? t("map.place.finding") : t("map.place.find")}
            </button>
          </form>
          {error ? (
            <p className="map-place-err" role="alert">
              {error}
            </p>
          ) : null}
          {hits?.length === 0 ? <p className="map-place-note">{t("map.place.none")}</p> : null}
          {hits && hits.length > 0 ? (
            <ul>
              {hits.map((hit, i) => (
                <li key={`${i}:${hit.lat},${hit.lon}`}>
                  <button type="button" disabled={busy != null} onClick={() => pick(hit)}>
                    <b>{hit.name}</b>
                    <span>{busy === hit ? t("map.place.drawing") : hit.detail}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="map-place-note">{t("map.place.sends")}</p>
        </div>
      ) : null}
      <button
        ref={chip}
        type="button"
        className="map-chip"
        aria-expanded={open}
        aria-label={t("map.place.change", { place: name })}
        onClick={() => (open ? close(false) : setOpen(true))}
      >
        <MapPinIcon size={13} aria-hidden="true" />
        <b>{name}</b>
        {region.chosen ? null : <span>{t("map.place.invite")}</span>}
        <ChevronDown size={13} aria-hidden="true" />
      </button>
    </div>
  );
}
