/**
 * 앱이 대화 기록에서 읽은 사실 (12-22 `{#receipt-ui}`) — 확인 명령과 돌아온 것 · 커밋과 PR · 큰 행동 · 바꾼 파일.
 *
 * 영수증 상세의 본문이자, 일지 상세의 「이 대화가 한 일」 칸이다(같은 뜻은 같은 모양 — 영수증 규칙 4). 앱은 통과 ·
 * 실패를 정하지 않는다: 명령이 돌려준 것을 보이고, 모르면 「결과 모름」 이라고 한다.
 */
import { CheckMark, X } from "@/components/Icons";
import { useT, type I18nKey } from "@/i18n";
import type { CheckRun, ConversationReceipt } from "@/lib/bindings";
import { clockOf } from "@/lib/whenLabel";

const KIND_KEY: Record<string, I18nKey> = {
  test: "receipt.kind.test",
  types: "receipt.kind.types",
  lint: "receipt.kind.lint",
  build: "receipt.kind.build",
  check: "receipt.kind.check",
};

/** 「시험 · 린트」 — 이 실행이 마지막인 확인의 종류. */
export function kindsLabel(t: ReturnType<typeof useT>["t"], kinds: readonly string[]): string {
  return kinds.map((k) => (KIND_KEY[k] ? t(KIND_KEY[k]) : k)).join(" · ");
}

/** 처음에 세우는 파일 수 — 나머지는 숫자로(영수증 규칙 5). */
const FILES_SHOWN = 12;
const COMMITS_SHOWN = 12;

function Check({ run }: { run: CheckRun }) {
  const { t } = useT();
  const word = run.ok == null ? t("receipt.unknown") : run.ok ? t("receipt.pass") : t("receipt.fail");
  return (
    <li className={"jd-vrow" + (run.ok === false ? " is-fail" : "")} title={run.command}>
      <span className="jd-vc mono">{run.command}</span>
      <span className="jd-vo">
        {[kindsLabel(t, run.kinds), run.ok == null ? word : null, clockOf(run.at)].filter(Boolean).join(" · ")}
      </span>
      <span className="jd-vk" role={run.ok == null ? undefined : "img"} aria-label={run.ok == null ? undefined : word}>
        {run.ok === false ? <X size={15} /> : run.ok ? <CheckMark size={15} /> : null}
      </span>
    </li>
  );
}

export function ReceiptFacts({
  receipt,
  title,
  onOpenFile,
}: {
  receipt: ConversationReceipt;
  title: string;
  onOpenFile: (path: string) => void;
}) {
  const { t } = useT();
  const { checks, commits, files, prs, actions } = receipt;
  const pass = checks.filter((c) => c.ok === true).length;
  const fail = checks.filter((c) => c.ok === false).length;
  const moreFiles = Math.max(0, files.length - FILES_SHOWN) + receipt.files_more;
  const total = files.length + receipt.files_more;
  return (
    <section className="jd-verify" aria-label={title}>
      <h3 className="sec-head jd-vh">
        <span className="jd-vh-name">{title}</span>
        {pass + fail > 0 ? (
          <span className="jd-vh-n mono">
            {pass > 0 ? `${pass} ✓` : null}
            {fail > 0 ? (
              <>
                {pass > 0 ? " · " : null}
                <b className="jd-vh-fail">{fail} ✗</b>
              </>
            ) : null}
          </span>
        ) : null}
      </h3>
      {checks.length > 0 ? (
        <div className="jd-vp">
          <ul className="jd-vrows">
            {checks.map((c, i) => (
              <Check key={i} run={c} />
            ))}
          </ul>
        </div>
      ) : (
        <p className="jd-verify-note">{t("receipt.noChecks")}</p>
      )}
      <dl className="jd-facts">
        {commits.length > 0 || prs.length > 0 ? (
          <>
            <dt>{t("receipt.commits", { n: commits.length })}</dt>
            <dd>
              <ul>
                {commits.slice(-COMMITS_SHOWN).map((c) => (
                  <li key={c.sha}>
                    <span className="mono">{c.sha}</span> {c.subject}
                  </li>
                ))}
                {commits.length > COMMITS_SHOWN ? <li>{t("receipt.more", { n: commits.length - COMMITS_SHOWN })}</li> : null}
                {prs.length > 0 ? <li className="mono">{prs.map((n) => `PR #${n}`).join(" · ")}</li> : null}
              </ul>
            </dd>
          </>
        ) : null}
        {actions.length > 0 ? (
          <>
            <dt>{t("receipt.actions")}</dt>
            <dd className="mono">{actions.join(" · ")}</dd>
          </>
        ) : null}
        {total > 0 ? (
          <>
            <dt>{t("receipt.files", { n: total })}</dt>
            <dd>
              <ul>
                {files.slice(0, FILES_SHOWN).map((f) => (
                  <li key={f}>
                    <button type="button" className="text-link is-quiet mono" onClick={() => onOpenFile(f)}>
                      {f}
                    </button>
                  </li>
                ))}
                {moreFiles > 0 ? <li>{t("receipt.more", { n: moreFiles })}</li> : null}
              </ul>
            </dd>
          </>
        ) : null}
      </dl>
    </section>
  );
}
