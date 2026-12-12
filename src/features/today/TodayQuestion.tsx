/**
 * Claude 의 질문에 답하는 칸 (MCP ask_user, 12-13 `TodayExceptions` 에서 갈라 왔다 — 편 볼 것과 원장 줄이 함께 쓴다).
 */

import { useState } from "react";

import { useT } from "@/i18n";
import type { TodayException } from "./todayModel";
import { mono } from "./todayRowText";

/**
 * Claude 의 질문에 답하는 칸 (MCP ask_user) — 앱 안에서 Claude 의 말을 읽고 답하는 곳은 여기뿐이라 질문은
 * 잘리지 않고 다 보인다(편지처럼). 고를 답이 있으면 단추로, 직접 쓸 수도 있다. 답하면 기다리던 도구가 그 답을
 * Claude 에게 돌려준다(앱 안 · 바깥 터미널 모두). 「보내기」 는 보통 단추다 — 채운 단추는 화면에 하나(영수증
 * 규칙 3, 「터미널에서 실행」). 비어 있으면 단추 대신 ↩ 표시만 둔다. 쓴 답은 실제로 간 뒤에 비운다 — 못 보냈으면
 * 사람이 쓴 문장을 그대로 둬 처음부터 다시 쓰지 않게.
 */
export function QuestionAnswer({
  ex,
  onAnswer,
  sentAt,
  sending,
  lead = false,
}: {
  ex: Extract<TodayException, { kind: "question" }>;
  /** 답을 보낸다 — 갔으면 `true`. */
  onAnswer: (id: string, answer: string) => Promise<boolean>;
  /** 보낸 시각(`HH:MM`) — 보냈는데 질문이 아직 서 있으면 그 사실을 말한다. */
  sentAt?: string;
  sending: boolean;
  /** 맨 위 볼 것이면 첫 고를 답이 채운 단추다. */
  lead?: boolean;
}) {
  const { t } = useT();
  const [text, setText] = useState("");
  const options = ex.item.options ?? [];
  const send = (answer: string, typedAnswer: boolean) => {
    const a = answer.trim();
    if (!a) return;
    void onAnswer(ex.item.id, a).then((ok) => {
      // 그사이 더 쓴 글은 지우지 않는다 — 보낸 그 글일 때만 비운다.
      if (ok && typedAnswer) setText((cur) => (cur.trim() === a ? "" : cur));
    });
  };
  const typed = text.trim() !== "";
  return (
    <div className="tdy-answer">
      {options.map((o, i) => (
        <button key={o} type="button" className={"btn sm tdy-option" + (lead && i === 0 ? " primary" : "")} disabled={sending} onClick={() => send(o, false)}>
          {o}
        </button>
      ))}
      <span className="tdy-answer-field">
        <input
          className="tdy-answer-input"
          value={text}
          placeholder={options.length > 0 ? t("today.check.answerOther") : t("today.check.answerPlaceholder")}
          aria-label={t("today.check.answerPlaceholder")}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send(text, true);
            }
          }}
        />
        {typed ? null : (
          <span className="kbd tdy-answer-hint" title={t("today.check.sendHint")} aria-hidden="true">
            ↩
          </span>
        )}
      </span>
      {typed ? (
        <button type="button" className="btn sm" disabled={sending} onClick={() => send(text, true)}>
          {t("send.submit")}
        </button>
      ) : null}
      {sentAt ? (
        <span className="tdy-sent">
          {t("today.check.sent")} · {mono(sentAt)}
        </span>
      ) : null}
    </div>
  );
}
