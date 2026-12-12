/**
 * 화면의 키 안내 한 줄 — 「j k 이동 · v 읽음」 같은 글에서 키만 키캡(`.kbd`)으로 세운다 (12-05, 12-13 키캡).
 *
 * 글은 사전(i18n)의 한 줄 그대로다: ` · ` 로 묶음을 가르고, 묶음 안에서 앞에 선 짧은 토큰(ASCII 한두 글자이거나
 * ⌘ ⌥ ⇧ ⌃ 로 시작, 또는 Windows · Linux 의 `Ctrl+E`)이 키, 나머지가 그 뜻이다. 흐린 글 한 줄이던 때는 무엇이 키이고
 * 무엇이 설명인지가 한눈에 갈리지 않았다. 화면 읽기에는 원래 글 한 줄로 읽힌다.
 *
 * 모양(12-13 시안 2판): 40px 한 줄, 위에 머리카락 선, 바탕 위(primitives.css `.key-hints`). `globals` 를 주면 오른쪽
 * 끝에 어느 화면에서나 같은 두 키(⌘E 다음 볼 것 · ⌘K 모든 동작)가 선다. 조합 키는 글쇠마다 캡 하나다(⌘ E 두 캡).
 */
import { useContext } from "react";
import { createPortal } from "react-dom";

import { useT } from "@/i18n";

import { KeyBarSlotContext } from "./toolbarSlot";

// 키는 글쇠에 적힌 글자다 — 한두 글자의 ASCII(`j` · `[` · `?`)이거나 조합 기호로 시작하거나, 맥 밖에서 `t()` 가 바꾼
// 조합(`Ctrl+E` · `Alt+N`)이다. 두 글자 낱말(「다음」)은 뜻이다.
// ↩ 와 맥 밖의 `Enter` 도 글쇠다(오늘의 「↩ 첫 동작」).
const isKey = (token: string) =>
  /^[⌘⌥⇧⌃↩]/.test(token) ||
  /^[\x21-\x7e]{1,2}$/.test(token) ||
  /^(?:Ctrl|Alt|Shift)\+\S+$/.test(token) ||
  token === "Enter";

export function parseKeyHints(text: string): { keys: string[]; label: string }[] {
  return text
    .split(" · ")
    .map((group) => {
      const tokens = group.trim().split(/\s+/).filter(Boolean);
      let n = 0;
      // 마지막 토큰은 뜻이다 — 「v 읽음」 의 뜻이 한 글자여도 키로 세지 않는다.
      while (n < tokens.length - 1 && isKey(tokens[n])) n += 1;
      return { keys: tokens.slice(0, n), label: tokens.slice(n).join(" ") };
    })
    .filter((g) => g.keys.length > 0 || g.label !== "");
}

/**
 * 키 하나를 글쇠마다의 캡으로 — `⌘E` → ⌘ · E, `⇧⌘D` → ⇧ · ⌘ · D, `Ctrl+E` → Ctrl · E. 조합이 아닌 키는 그대로 하나.
 * 단추 · 특보 띠 안의 키는 `components/KeyCaps` 가 같은 규칙으로 세운다(영수증 규칙 4).
 */
export function keyCaps(key: string): string[] {
  if (key.length > 1 && key.includes("+")) return key.split("+").filter(Boolean);
  const mods = /^[⌘⌥⇧⌃]+/.exec(key)?.[0] ?? "";
  const rest = key.slice(mods.length);
  return [...mods, ...(rest ? [rest] : [])];
}

function HintGroups({ text }: { text: string }) {
  return (
    <>
      {parseKeyHints(text).map((g, i) => (
        <span key={i} className="key-hint" aria-hidden="true">
          {g.keys.flatMap(keyCaps).map((k, j) => (
            <kbd key={j} className="kbd">
              {k}
            </kbd>
          ))}
          <span>{g.label}</span>
        </span>
      ))}
    </>
  );
}

export function KeyHints({ text, className, globals = false }: { text: string; className?: string; globals?: boolean }) {
  const { t } = useT();
  const slot = useContext(KeyBarSlotContext);
  // 셸 안에서는 창 바닥의 자리로 — 거기서는 늘 오른쪽 끝에 ⌘E · ⌘K 가 서고, 화면이 준 자리 잡기 클래스는 쓰지 않는다.
  const end = globals || slot ? t("keys.globalHint") : null;
  const line = (
    <p className={"key-hints" + (!slot && className ? ` ${className}` : "")}>
      <span className="sr-only">{end ? `${text} · ${end}` : text}</span>
      {/* 화면의 키는 제 칸에 — 좁으면 이 칸만 뒤에서부터 묶음째 접히고 오른쪽 끝의 둘은 늘 온전히 선다. */}
      <span className="key-hints-main">
        <HintGroups text={text} />
      </span>
      {end ? (
        <span className="key-hints-end">
          <HintGroups text={end} />
        </span>
      ) : null}
    </p>
  );
  return slot ? createPortal(line, slot) : line;
}
