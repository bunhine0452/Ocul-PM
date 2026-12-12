/**
 * 단추 안의 키 — 낱 키마다 키캡 하나, 바깥 `<kbd>` 하나로 묶는다(HTML 의 키 조합 표기: kbd 안의 kbd). 12-13 시안 2판.
 *
 * 화면 읽기에는 숨긴다 — 단추 이름은 동작 이름이고, 키는 단추의 `aria-keyshortcuts` 가 따로 말한다. ⌘K 팔레트
 * (`lib/screenActions`)는 단추 안 첫 `<kbd>` 의 글자를 그 줄의 단축키로 읽으므로, 묶음 글자가 그 OS 의 표기
 * 그대로가 되게 한다(맥 「⌘↩」, 그 밖 「Ctrl+Enter」 — 「+」 는 글자로만 있고 눈에는 키캡 사이 틈이다).
 */
import { Fragment } from "react";

import { kbd } from "@/lib/kbd";
import "./keyCaps.css";

/**
 * 맥 표기의 키 조합(`⌘↩` · `v`) → 이 OS 의 키캡 글자들과, 사이에 「+」 를 두는 표기인지. `family` 는 `kbd()` 의 것 —
 * 터미널 화면의 키는 그 밖 OS 에서 Shift 를 하나 더 얹는다(⌘T → Ctrl+Shift+T).
 */
export function capsOf(keys: string, family: "app" | "terminal" = "app"): { caps: string[]; plus: boolean } {
  const shown = kbd(keys, family);
  const plus = shown.length > 1 && shown.includes("+");
  return { caps: plus ? shown.split("+") : Array.from(shown), plus };
}

/** `shown` 은 이미 이 OS 의 표기로 바뀐 글자다(`Ctrl+E` · `⌘E`) — `kbd()` 를 다시 지나지 않고 캡으로만 가른다. */
function capsOfShown(shown: string): { caps: string[]; plus: boolean } {
  const plus = shown.length > 1 && shown.includes("+");
  return { caps: plus ? shown.split("+").filter(Boolean) : Array.from(shown), plus };
}

export function KeyCaps({
  keys,
  family = "app",
  shown = false,
}: {
  keys: string;
  family?: "app" | "terminal";
  /** `keys` 가 이미 이 OS 의 표기다 — 다시 옮기지 않는다. */
  shown?: boolean;
}) {
  const { caps, plus } = shown ? capsOfShown(keys) : capsOf(keys, family);
  return (
    <kbd className="kbd-keys" aria-hidden="true">
      {caps.map((c, i) => (
        <Fragment key={i}>
          {plus && i > 0 ? <span className="sr-only">+</span> : null}
          <kbd className="kbd">{c}</kbd>
        </Fragment>
      ))}
    </kbd>
  );
}
