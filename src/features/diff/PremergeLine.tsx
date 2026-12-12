import { Fragment, useState, type ReactNode } from "react";

import { CheckMark } from "@/components/Icons";
import { useT } from "@/i18n";
import { premergeProblems, premergeState, type PremergeCheck } from "./premerge";

// 합치기 전 점검 한 줄 (12-12 #premerge-line) — 변경 화면 머리에서 「이거 합쳐도 되나」 에 답한다.
//
// 걸린 것만 칩으로 선다(영수증 규칙 1 · 4: danger · warn 칩, 맡긴 것은 머리카락 선). 다 괜찮으면 회색 ✓ 의 접힌 한
// 줄이고, 펴면 무엇을 봤는지가 숫자로 선다(규칙 5). 모르는 항목이 있으면 아무 말도 하지 않는다.
//
// 예전의 「일지 없음」 띠(`UnrecordedBanner`, 일지 없는 파일을 골랐을 때만 diff 위에 서던 것)는 이 줄로 들어왔다 —
// 띠가 둘이 되지 않게. 그 두 동작(「일지 맡기기」 · 「직접 기록」)은 `children` 으로 줄 끝에 선다. 채운 단추는 여전히
// 하나다: 보낼 메모가 없을 때의 「일지 맡기기」.
//
// 12-13 시안 2판: 칩은 이름만, 수는 칩 뒤의 기계 글씨다(「약화 1」 이 칩 안에 한 덩이로 서던 것). 걸린 것 뒤에 통과한
// 것이 회색 ✓ 한 줄로 수와 함께 선다(「✓ 검증 없음 0 · 막힘 0」) — 무엇을 봤는지가 숫자로 남는다(규칙 5).

export function PremergeLine({ checks, children }: { checks: readonly PremergeCheck[]; children?: ReactNode }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const state = premergeState(checks);
  if (state === "unknown") return null;
  const passed = checks.filter((c) => c.count === 0);

  if (state === "clear") {
    return (
      <div className="chg-pre is-clear">
        <button
          type="button"
          className="chg-pre-fold"
          aria-expanded={open}
          title={t("diff.pre.clearTitle")}
          onClick={() => setOpen((v) => !v)}
        >
          <span>{t("diff.pre.title")}</span>
          <CheckMark size={13} aria-hidden="true" />
        </button>
        {open ? (
          <span className="chg-pre-all">
            {checks.map((c, i) => (
              <Fragment key={c.id}>
                {i > 0 ? <span aria-hidden="true"> · </span> : null}
                <span>
                  {c.label} <span className="chg-pre-n">{c.count}</span>
                </span>
              </Fragment>
            ))}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className="chg-pre" role="status">
      <span className="chg-pre-label">{t("diff.pre.title")}</span>
      {premergeProblems(checks).map((c) => (
        <span key={c.id} className="chg-pre-item" title={c.title}>
          <span className={"chip " + c.tone} data-check={c.id}>
            {c.label}
          </span>{" "}
          <span className="chg-pre-n">{c.count}</span>
        </span>
      ))}
      {passed.length > 0 ? (
        <span className="chg-pre-pass">
          <CheckMark size={13} aria-hidden="true" />
          {passed.map((c, i) => (
            <Fragment key={c.id}>
              {i > 0 ? <span aria-hidden="true"> · </span> : null}
              <span>
                {c.label} <span className="chg-pre-n">0</span>
              </span>
            </Fragment>
          ))}
        </span>
      ) : null}
      {children ? <span className="chg-pre-act">{children}</span> : null}
    </div>
  );
}
