// `_report.json` 한 장의 모양 — 브라우저에서 문자열(JSON.stringify)로 건너온 값을 값으로 풀어 적는다.
// 문자열째 적으면 `"ipcMissing": "{}"` 의 길이 2 가 「핸들러 없는 명령 2개」로 읽힌다(2026-12-13 에 실제로 그렇게 읽혔다).

const parse = (s) => {
  if (typeof s !== "string") return s ?? null;
  try { return JSON.parse(s); } catch { return null; }
};

/** 찍은 직후의 날것(`ipcMissing` · `ipcErrors` · `dump` 가 JSON 문자열)을 보고서 한 장으로. */
export function tidy(out) {
  const missing = parse(out.ipcMissing);
  const errs = parse(out.ipcErrors);
  return {
    ...out,
    // 핸들러 없는 명령은 이름의 목록으로 — 비면 [] 이라 길이가 곧 개수다.
    ipcMissing: Array.isArray(missing) ? missing : Object.keys(missing ?? {}),
    ipcErrors: Array.isArray(errs) ? errs : [],
    // 측정(audit.js)이 깨진 JSON 을 내면 날것을 그대로 둔다 — 지우면 왜 비었는지 못 본다.
    ...(out.dump === undefined ? {} : { dump: parse(out.dump) ?? out.dump }),
  };
}

/** 그 장의 문제를 사람 말로 — 없으면 []. 옛 보고서(문자열 칸)도 읽는다. */
export function problemsOf(raw) {
  const r = tidy(raw);
  return [
    r.exceptions?.length ? `예외 ${r.exceptions.length}` : "",
    r.ipcMissing.length ? `핸들러 없음 ${r.ipcMissing.join(",")}` : "",
    r.ipcErrors.length ? `IPC 오류 ${r.ipcErrors.length}` : "",
    r.stepFailures?.length ? "단추 못 찾음" : "",
    r.mounted ? "" : "앱이 안 떴어요(뿌리가 비었어요)",
  ].filter(Boolean);
}
