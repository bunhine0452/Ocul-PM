/**
 * 화면의 키 안내 한 줄 — 「j k 이동 · v 읽음」 같은 글에서 키만 키 모양(`.kbd`)으로 세운다 (12-05).
 *
 * 글은 사전(i18n)의 한 줄 그대로다: ` · ` 로 묶음을 가르고, 묶음 안에서 앞에 선 짧은 토큰(ASCII 한두 글자이거나
 * ⌘ ⌥ ⇧ ⌃ 로 시작)이 키, 나머지가 그 뜻이다. 흐린 글 한 줄이던 때는 무엇이 키이고 무엇이 설명인지가 한눈에
 * 갈리지 않았다. 화면 읽기에는 원래 글 한 줄로 읽힌다.
 */

// 키는 글쇠에 적힌 글자다 — 한두 글자의 ASCII(`j` · `[` · `?`)이거나 조합 기호로 시작한다. 두 글자 낱말(「다음」)은 뜻이다.
const isKey = (token: string) => /^[⌘⌥⇧⌃]/.test(token) || /^[\x21-\x7e]{1,2}$/.test(token);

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

export function KeyHints({ text, className }: { text: string; className?: string }) {
  return (
    <p className={"key-hints" + (className ? ` ${className}` : "")}>
      <span className="sr-only">{text}</span>
      {parseKeyHints(text).map((g, i) => (
        <span key={i} className="key-hint" aria-hidden="true">
          {g.keys.map((k, j) => (
            <kbd key={j} className="kbd">
              {k}
            </kbd>
          ))}
          <span>{g.label}</span>
        </span>
      ))}
    </p>
  );
}
