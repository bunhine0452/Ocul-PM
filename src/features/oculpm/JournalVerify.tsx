import { useMemo } from "react";
import { CheckMark, X } from "@/components/Icons";
import { MachineText } from "@/components/MachineText";
import { useT } from "@/i18n";
import { unverifiedLines, verificationPanel, type VerifyRow } from "./verification";

// 일지의 검증 판 (12-13 시안 2판 #journal-screen) — 제목 바로 아래, 이 화면의 중심. 머리 한 줄(「검증 4 ✓ · 미확인 1」 ·
// 오른쪽에 바꾼 파일), 그 아래 기계 판(--bg-inset)에 명령마다 한 줄 `$ 명령 · 결과 끝 줄 · ✓/✗`, 판 아래 칸에 `미확인:`
// 줄. 명령으로 읽지 못한 문장은 판 밖 사람 글로 남는다(`verificationPanel` 의 `rest`) — 잃지 않는다.
// 예전 상자는 명령 · 결과 · 메모가 한 문단으로 흘러 한 줄 안에서 글꼴이 번갈아 바뀌었다.

function Row({ row }: { row: VerifyRow }) {
  const { t } = useT();
  const word = row.mark === "fail" ? t("verdict.fail") : row.mark === "pass" ? t("verdict.pass") : null;
  return (
    <li className={"jd-vrow" + (row.mark === "fail" ? " is-fail" : "")} title={row.full || undefined}>
      <span className="jd-vc mono">{row.command}</span>
      <span className="jd-vo mono">{row.result}</span>
      <span className="jd-vk" role={word ? "img" : undefined} aria-label={word ?? undefined}>
        {row.mark === "fail" ? <X size={15} /> : row.mark === "pass" ? <CheckMark size={15} /> : null}
      </span>
    </li>
  );
}

export function JournalVerify({
  body,
  level,
  said,
  missing,
  files,
}: {
  /** 일지 본문(디스크) — 검증 칸을 여기서 읽는다. */
  body: string;
  /** 증거 등급 — 0 칸 없음 · 1 칸만 · 2 명령 증거. */
  level: number;
  /** 등급 1 의 이유가 「안 봤다고 적음」 인가. */
  said: boolean;
  /** 증거를 요구하는 유형인데 증거도 사람 확인도 없다 — 칩이 호박색이고 이유 문장이 선다. */
  missing: boolean;
  /** 이 일지가 바꾼 파일(frontmatter) — 머리 오른쪽에 수와 이름. */
  files: readonly string[];
}) {
  const { t } = useT();
  const panel = useMemo(() => verificationPanel(body), [body]);
  // 검증 칸의 `미확인:` 줄 (템플릿 v22) — 결과 줄과 섞지 않고 판 아래 칸에 따로 선다.
  const checks = useMemo(() => unverifiedLines(body), [body]);
  const pass = panel.rows.filter((r) => r.mark === "pass").length;
  const fail = panel.rows.filter((r) => r.mark === "fail").length;
  const counted = pass + fail + checks.length > 0;
  // 칩의 색은 목록 · 필터와 같은 정의(`evidenceStateOf`)를 따른다 — 호박색은 증거를 요구하는 유형에서만(영수증 규칙 4).
  const chip =
    level >= 2 ? null : said ? t("journal.verify.saysUnchecked") : level === 1 ? t("journal.verify.noCommand") : t("journal.evidence.missing");
  const names = files.map((f) => f.split("/").pop() ?? f);
  const groups = panel.rows.reduce<Array<{ label?: string; rows: VerifyRow[] }>>((acc, r) => {
    if (r.label || acc.length === 0) acc.push({ label: r.label, rows: [] });
    acc[acc.length - 1].rows.push(r);
    return acc;
  }, []);
  return (
    <section className="jd-verify" aria-label={t("journal.verify.aria")}>
      <h3 className="sec-head jd-vh">
        <span className="jd-vh-name">{t("journal.verify.title")}</span>
        {counted ? (
          <span className="jd-vh-n mono" title={t("journal.verify.counts", { pass, fail, unk: checks.length })}>
            {pass > 0 ? `${pass} ✓` : null}
            {fail > 0 ? (
              <>
                {pass > 0 ? " · " : null}
                <b className="jd-vh-fail">{fail} ✗</b>
              </>
            ) : null}
            {checks.length > 0 ? `${pass + fail > 0 ? " · " : ""}${t("journal.verify.countUnverified", { n: checks.length })}` : null}
          </span>
        ) : null}
        {chip ? <span className={missing ? "chip warn" : "chip hairline"}>{chip}</span> : null}
        {names.length > 0 ? (
          <span className="jd-vh-files" title={files.join("\n")}>
            {t("journal.row.files", { n: files.length })} · <span className="mono">{names.join(" · ")}</span>
          </span>
        ) : null}
      </h3>
      {missing ? (
        <p className="jd-verify-note">
          {said ? t("journal.verify.saysUncheckedNote") : level === 0 ? t("journal.verify.noSection") : t("journal.verify.claimOnly")}
        </p>
      ) : null}
      {panel.rows.length > 0 || checks.length > 0 ? (
        <div className="jd-vp">
          {groups.map((g, i) => (
            <div key={i} className="jd-vgroup">
              {g.label ? <p className="jd-vlabel">{g.label}</p> : null}
              <ul className="jd-vrows">
                {g.rows.map((r, j) => (
                  <Row key={j} row={r} />
                ))}
              </ul>
            </div>
          ))}
          {checks.length > 0 ? (
            <ul className="jd-vunk">
              {checks.map((c, i) => (
                <li key={i}>
                  <span className="chip warn" title={t("journal.verify.humanCheckTitle")}>
                    {t("journal.verify.unverifiedChip")}
                  </span>
                  <span className="jd-vunk-t">
                    <MachineText text={c} />
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {/* 명령으로 읽지 못한 문장 — 사람 글이다. 백틱 조각만 기계 글씨로(`MachineText`). */}
      {panel.rest.length > 0 ? (
        <ul className="jd-vrest">
          {panel.rest.map((line, i) => (
            <li key={i}>
              <MachineText text={line} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
