/**
 * 설정 한 쪽의 조각 — 묶음(머리 + 줄들) · 줄(라벨 · 값 · 동작) · 고르기(라디오 묶음) · 「고칠 것」 보고.
 * 네 묶음이 같은 모양으로 서도록 한 곳에 둔다.
 *
 * 11-15 (#settings-status): 줄은 세 칸 격자다 — 라벨 240px · 값 · 동작. 동작 단추는 모든 줄에서 오른쪽
 * 한 세로선에 선다(세 세로선이던 것). 설명이 두 줄을 넘으면 줄 아래 전체 폭으로 내려간다 — 200px 칸에서
 * 세 줄로 꺾여 조사가 줄 머리로 갔다.
 *
 * 12-13 시안 2판(#diff-terminal-settings): 카드(12px 모서리 흰 판 넷)를 걷었다 — 묶음은 머리 한 줄(`.sec-head`,
 * 이름 + 아랫선)과 원장 줄들이고, 바탕은 화면 바탕 하나다. 줄의 동작은 조용한 단추.
 */
import { createContext, useContext, useEffect, type ReactNode } from "react";

import { RadioSeg, type RadioSegOption } from "@/components/RadioSeg";
import type { SettingsSection } from "@/lib/settingsNav";

export function PrefsCard({
  id,
  title,
  action,
  arrived = 0,
  children,
}: {
  id: string;
  title: string;
  /** 칸 머리 오른쪽 — 「다시 확인」 같은 칸 전체의 동작. */
  action?: ReactNode;
  /** 다른 화면에서 이 칸으로 바로 왔다 — 올 때마다 늘어나는 수(머리를 한 번 표시한다). */
  arrived?: number;
  children: ReactNode;
}) {
  const titleId = `${id}-title`;
  return (
    <section id={id} className="prefs-card" aria-labelledby={titleId}>
      <div className="sec-head prefs-head">
        {/* 도착 표시 — 새로 그려질 때만 옅은 면에서 사라진다(@starting-style). 움직임은 응답일 때만. */}
        {arrived > 0 ? <span key={arrived} className="prefs-arrive" aria-hidden="true" /> : null}
        {/* tabIndex -1 — 다른 곳에서 이 칸으로 바로 오면 포커스가 여기 선다(Tab 차례에는 들지 않는다). */}
        <h2 id={titleId} tabIndex={-1}>
          {title}
        </h2>
        {action ? <div className="prefs-head-act">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** 설명이 라벨 칸(240px)에서 두 줄을 넘는가 — 한글 · 전각은 한 칸, 그 밖은 반 칸 남짓으로 어림한다. */
export function isLongMeta(text: string): boolean {
  let width = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    // 한글 자모 · CJK 기호와 한자 · 한글 음절 · 전각 — 글자 하나가 한 칸(12px).
    const wide =
      (cp >= 0x1100 && cp <= 0x11ff) || (cp >= 0x3000 && cp <= 0x9fff) || (cp >= 0xac00 && cp <= 0xd7af) || (cp >= 0xff00 && cp <= 0xffef);
    width += wide ? 12 : 6.6;
  }
  return width > 2 * 236;
}

/**
 * 설명 글자 안의 `…` 는 명령 · 경로라 기계 글씨(`<code>`)로 — 영수증 규칙 2 (11-15 검수: 「/theme」 이 본문 서체였다).
 * 사전 값은 글자로 남고(`isLongMeta` 가 그대로 잰다), 그릴 때만 가른다.
 */
export function metaText(meta: ReactNode): ReactNode {
  if (typeof meta !== "string" || !meta.includes("`")) return meta;
  return meta.split(/`([^`]+)`/).map((part, i) => (i % 2 ? <code key={i} className="mono">{part}</code> : part));
}

export function PrefsRow({
  label,
  meta,
  actions,
  top = false,
  children,
}: {
  label: string;
  meta?: ReactNode;
  /** 줄의 동작 단추 — 오른쪽 한 세로선. 조용한 단추(`btn ghost quiet`, 12-13)다 — 채운 단추는 쪽에 하나도 없다. */
  actions?: ReactNode;
  /** 값이 여러 줄로 긴 줄(기기를 떠나는 것 · 진단) — 이름을 세로 가운데가 아니라 위에 세운다. */
  top?: boolean;
  children?: ReactNode;
}) {
  const long = typeof meta === "string" && isLongMeta(meta.replace(/`/g, ""));
  return (
    <div className={"prefs-row" + (long ? " has-long-meta" : "") + (actions ? "" : " no-act") + (top ? " is-top" : "")}>
      <div className="prefs-label">
        <div className="prefs-name">{label}</div>
        {meta && !long ? <div className="prefs-meta">{metaText(meta)}</div> : null}
      </div>
      <div className="prefs-val">{children}</div>
      {actions ? <div className="prefs-act">{actions}</div> : null}
      {meta && long ? <div className="prefs-meta prefs-meta-long">{metaText(meta)}</div> : null}
    </div>
  );
}

/** 여럿 중 하나 — `.seg` 라디오 묶음 (게이트 규칙 21). 지금 값이 목록에 없으면 아무것도 안 고른다. */
export function PrefsSeg<T extends string>(props: {
  label: string;
  value: T | null;
  options: ReadonlyArray<RadioSegOption<T>>;
  onChange: (next: T) => void;
}) {
  return <RadioSeg<T> {...props} />;
}

/** 맨 위 「고칠 것」 한 줄의 한 항목 — 어느 칸의 무엇이 어떻게. */
export interface PrefsFix {
  section: SettingsSection;
  label: string;
  detail: string;
  /** 판 번호처럼 기계 글씨인가 (영수증 규칙 2). */
  mono?: boolean;
  /**
   * 사람의 말(`detail`) 뒤에 붙는 기계 글씨 꼬리 — 경로 · OS 의 이유. 꼬리만 두면 맨 위 줄에서 무엇이 잘못됐는지
   * 말하는 문장이 빠지고, 한국어 화면에 영어 OS 문구 한 줄만 섰다(11-15 재검수).
   */
  code?: string;
  /**
   * 이 항목이 원인이라 함께 설 까닭이 없는 다른 항목의 열쇠 (tech-backlog `#love-fix-dup`). 플러그인이 꺼졌으면
   * 「플러그인 신호 없음」 은 그 결과다 — 맨 위 줄에 원인과 결과가 둘로 서면 고칠 것이 둘로 읽힌다.
   */
  covers?: readonly string[];
}

/** 맨 위 줄에 설 항목 — 다른 항목이 원인으로 덮은 것은 뺀다. 열쇠는 보고한 칸의 것 그대로(React key 로 쓴다). */
export function visibleFixes(fixes: ReadonlyMap<string, PrefsFix>): Array<[string, PrefsFix]> {
  const covered = new Set<string>();
  for (const [key, fix] of fixes) for (const k of fix.covers ?? []) if (k !== key) covered.add(k);
  return [...fixes].filter(([key]) => !covered.has(key));
}

type Report = (key: string, fix: PrefsFix | null) => void;
const FixContext = createContext<Report>(() => {});
export const PrefsFixProvider = FixContext.Provider;

/** 칸이 고칠 것을 맨 위 한 줄에 올린다 — 없어지면 내린다. */
export function useReportFix(key: string, fix: PrefsFix | null): void {
  const report = useContext(FixContext);
  const sig = fix
    ? `${fix.section}\0${fix.label}\0${fix.detail}\0${fix.mono ? 1 : 0}\0${fix.code ?? ""}\0${(fix.covers ?? []).join(",")}`
    : "";
  useEffect(() => {
    report(key, fix);
    return () => report(key, null);
    // 같은 내용이면 다시 올리지 않는다 — 객체는 그릴 때마다 새로 만든다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report, key, sig]);
}
