/** 뒤처진 프로젝트 하나를 한 줄로 — 오늘의 줄(툴팁 · 편 판)과 설정의 줄이 같은 문장이다. */
import type { I18nKey, TVars } from "@/i18n";
import type { ProjectLag } from "@/lib/bindings";

type T = (key: I18nKey, vars?: TVars) => string;

export function lagLine(t: T, lag: ProjectLag): string {
  const { rules, plugin } = lag;
  return [
    rules ? t(rules.edited ? "lag.rulesEdited" : "lag.rules", { from: rules.from_version, to: rules.to_version }) : null,
    plugin ? t("lag.plugin", { from: plugin.installed, to: plugin.bundled }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
