import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowLeft, ChevronDown } from "@/components/Icons";
import { RadioSeg, type RadioSegOption } from "@/components/RadioSeg";
import { useT, type I18nKey } from "@/i18n";
import type { EntryType } from "@/lib/bindings";
import { JournalSearchInput } from "./JournalSearchInput";

// 일지 목록 칸의 머리 (11-15 → 12-13 시안 2판) — 한 줄: 찾기 `/` · 기간 ▾ · 종류 ▾ · 「검증 없음만」. 거를 때만 그 아래에
// 숫자 한 줄. 검색과 필터는 목록을 거르므로 목록 위에 산다 — 셸 윗줄에 두면 탭 넷과 한 줄을 다퉜다 (4.0 윗줄 개편).
// 예전 세 줄(검색 · 기간 / 종류 다섯 칸 / 거르기)은 목록 칸 320 에서 종류 칸이 두 줄로 꺾였다.

export type Filter = "all" | "fix" | "feature" | "refactor" | "chore";

export const FILTERS: { id: Filter; labelKey: I18nKey; types: EntryType[] }[] = [
  { id: "all", labelKey: "journal.filter.all", types: [] },
  { id: "fix", labelKey: "journal.filter.fix", types: ["bug", "error"] },
  { id: "feature", labelKey: "journal.filter.feature", types: ["feature"] },
  { id: "refactor", labelKey: "journal.filter.refactor", types: ["refactor"] },
  { id: "chore", labelKey: "journal.filter.chore", types: ["chore"] },
];

// 하나를 고르는 칸들은 앱의 한 벌(`RadioSeg`)이다 (11-15 RC-19) — ▾ 로 여는 칸 안에 그 묶음을 세로로 세운다. 막힌 칸
// (종류 · 검증으로 거르는 동안의 「최근 14일」)은 `blockedReason` 으로 그대로 막힌다(누르면 이유가 툴팁에 남고 닫히지 않는다).

/**
 * ▾ 로 여는 고르기 하나 — 단추는 지금 값을 말하고(「14일 ▾」 · 「기능 ▾」), 누르면 아래에 라디오 묶음이 선다. 누르거나
 * Enter 로 고르면 닫히고 단추로 돌아온다. 방향키는 고르며 남는다(RadioSeg). Esc · 바깥 누름 · 포커스가 나가면 닫힌다.
 * `aria-haspopup` 이 있어 ⌘K 「지금 화면」 에는 서지 않는다(`lib/screenActions` — 고른 뒤 또 고르게 된다).
 */
function FilterPop<T extends string>({
  group,
  label,
  on,
  value,
  options,
  onChange,
}: {
  /** 묶음 이름(「기간」) — 단추와 라디오 묶음의 읽는 이름. */
  group: string;
  /** 단추에 보이는 지금 값. */
  label: string;
  /** 기본값이 아니다 — 단추 글자가 본문 잉크로 선다. */
  on: boolean;
  value: T;
  options: ReadonlyArray<RadioSegOption<T>>;
  onChange: (next: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLElement>('.jl-pop .seg-item[tabindex="0"]')?.focus();
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }, [open]);
  const close = () => {
    setOpen(false);
    btn.current?.focus();
  };
  return (
    <span
      ref={wrap}
      className="jl-pop-wrap"
      onBlur={(e) => {
        if (open && !wrap.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={btn}
        type="button"
        className={"jl-fq" + (on ? " is-on" : "")}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${group} ${label}`}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
        <ChevronDown size={11} aria-hidden="true" />
      </button>
      {open ? (
        <div
          className="jl-pop"
          onClick={(e) => {
            // 고른 칸을 누름(Enter · Space 도 누름이다) — 닫고 단추로. 막힌 칸은 누름이 여기까지 오지 않는다(`blocked`).
            if ((e.target as Element).closest(".seg-item")) close();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              close();
            }
          }}
        >
          <RadioSeg label={group} value={value} options={options} onChange={onChange} />
        </div>
      ) : null}
    </span>
  );
}

export function JournalHead({
  searchRef,
  onQuery,
  onFirst,
  onLeaveSearch,
  searching,
  filter,
  onFilter,
  onlyMissing,
  missingCount,
  onToggleMissing,
  dayLabel = null,
  dayOnly = false,
  onToggleDay,
  allPeriod,
  periodLocked,
  onPeriod,
  rank,
  onRank,
  countText,
  onBack,
}: {
  searchRef: RefObject<HTMLInputElement | null>;
  onQuery: (query: string) => void;
  onFirst: (query: string) => void;
  onLeaveSearch: () => void;
  searching: boolean;
  filter: Filter;
  onFilter: (f: Filter) => void;
  onlyMissing: boolean;
  /** 켜졌을 때 걸린 수 — warn 숫자로 선다. */
  missingCount: number | null;
  onToggleMissing: () => void;
  /**
   * 「검증 없음만」 에 실어 온 날이 있으면 그 날의 말(「오늘만」) — 그 날로 좁히고 넓히는 전환 단추다. 눌러도
   * 사라지지 않고 눌림만 바뀐다(포커스가 단추에 남는다).
   */
  dayLabel?: string | null;
  /** 지금 그 날로 좁혔는가 — 좁힌 동안은 기간 칸이 서지 않는다(목록은 하루치인데 「전체 기간」 이 고른 채였다). */
  dayOnly?: boolean;
  onToggleDay?: () => void;
  allPeriod: boolean;
  /** 종류 · 검증으로 거르는 동안은 전체 기간에서만 찾는다 — 「최근 14일」 이 막힌다. */
  periodLocked: boolean;
  onPeriod: (all: boolean) => void;
  /** 검색 결과의 순서 — 관련도(기본) / 최신. */
  rank: boolean;
  onRank: (rank: boolean) => void;
  /** 숫자 한 줄 — 「조건에 맞는 312 · 표시 200」. 거르지 않으면 없다. */
  countText: string | null;
  /** 다른 화면에서 건너왔을 때 — 출발 화면으로. */
  onBack?: () => void;
}) {
  const { t } = useT();
  const kind = FILTERS.find((f) => f.id === filter) ?? FILTERS[0];
  return (
    <div className="jl-head">
      <div className="jl-head-row">
        {onBack ? (
          <button type="button" className="iconbtn sm" onClick={onBack} aria-label={t("journal.backToPlan")} title={t("journal.backToPlan")}>
            <ArrowLeft size={15} />
          </button>
        ) : null}
        <JournalSearchInput inputRef={searchRef} onQuery={onQuery} onFirst={onFirst} onLeave={onLeaveSearch} />
        {searching ? (
          <FilterPop
            group={t("journal.orderAria")}
            label={rank ? t("journal.order.rank") : t("journal.order.recent")}
            on={!rank}
            value={rank ? "rank" : "recent"}
            options={[
              { id: "rank", label: t("journal.order.rank") },
              { id: "recent", label: t("journal.order.recent") },
            ]}
            onChange={(id) => onRank(id === "rank")}
          />
        ) : dayOnly ? null : (
          <FilterPop
            group={t("journal.periodAria")}
            label={allPeriod ? t("journal.period.all") : t("journal.period.recentShort")}
            on={allPeriod}
            value={allPeriod ? "all" : "recent"}
            options={[
              { id: "recent", label: t("journal.period.recent"), blockedReason: periodLocked ? t("journal.period.locked") : null },
              { id: "all", label: t("journal.period.all") },
            ]}
            onChange={(id) => onPeriod(id === "all")}
          />
        )}
        <FilterPop
          group={t("journal.typeFilterAria")}
          label={filter === "all" ? t("journal.filter.kind") : t(kind.labelKey)}
          on={filter !== "all"}
          value={filter}
          options={FILTERS.map((f) => ({ id: f.id, label: t(f.labelKey) }))}
          onChange={onFilter}
        />
        <button
          type="button"
          className="jl-fq jl-only"
          aria-pressed={onlyMissing}
          // 키는 툴팁에 — 거르는 한 줄에는 키 표기 한 칸이 설 자리가 없다. 알린 키 = 듣는 키(치트시트도 같다).
          title={`${t("journal.filterNoEvidenceTitle")} (u)`}
          onClick={onToggleMissing}
        >
          {t("journal.filterNoEvidence")}
          {onlyMissing && missingCount != null ? (
            <>
              {" "}
              <span className="jl-warn-n">{missingCount}</span>
            </>
          ) : null}
        </button>
        {onlyMissing && dayLabel ? (
          <button
            type="button"
            className="jl-fq jl-only"
            aria-pressed={dayOnly}
            title={t(dayOnly ? "journal.dayScopeTitle" : "journal.dayScopeOffTitle")}
            onClick={onToggleDay}
          >
            {dayLabel}
          </button>
        ) : null}
      </div>
      {countText ? <p className="jl-count">{countText}</p> : null}
    </div>
  );
}
