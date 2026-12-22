/**
 * claude 가 두 곳에 깔려 있고 버전이 다르다 — 터미널이 claude 를 띄울 때 한 번 알린다 (2026-12-22, 사용자 요청).
 *
 * 겪은 일: `~/.local/bin/claude`(2.1.330)와 fnm 의 npm 전역(2.1.355)이 함께 있었고 `claude update` 는 한쪽만
 * 올렸다. 올린 줄 알았는데 터미널은 옛 것을 띄웠고, 새 모델은 「이 버전에서는 못 쓴다」 로 막혀 있었다.
 *
 * 셸이 claude 줄 앞에서 자기 PATH 를 표지(OSC 6973, `terminal_env.rs` 의 `PATH_POSIX`)로 찍고, 여기서 그 글을
 * 꺼내 앱에 묻는다(`oculpm/claude_installs.rs` — 파일만 본다). 앱이 받은 PATH 가 아니라 **그 셸의** PATH 여야
 * 한다: Finder 로 뜬 앱의 PATH 에는 fnm · nvm 의 칸이 없다. 표지를 못 찍는 셸(nushell · csh · PowerShell)은 조용하다.
 *
 * 네트워크가 없으니 「새 버전이 나왔다」 는 모른다 — 아는 것은 「여럿이고 서로 다르다」 뿐이다.
 */

import { hooksApi } from "@/api/claudeSurface";
import { t } from "@/i18n";
import type { ClaudeInstall } from "@/lib/bindings";
import { toast } from "@/lib/toast";

/** 셸이 찍은 PATH — 화면에는 안 그려진다(xterm 은 모르는 OSC 번호를 버린다). */
// eslint-disable-next-line no-control-regex -- 터미널 표지(ESC · BEL)를 읽는다
const PATH_MARK = /\x1b\]6973;ocul-path=([^\x07\x1b]*)\x07/;

/** 표지의 머리 — 조각으로 와서 아직 닫히지 않은 표지를 알아본다(`launchCheck.ts`). */
export const PATH_MARK_OPEN = "\x1b]6973;ocul-path=";
/** 닫히지 않은 표지를 기다려 주는 한도 — 앱이 받는 PATH 의 한도(`claude_installs.rs` 의 `MAX_PATH_LEN`)와 같다. */
export const PATH_MARK_MAX = 32 * 1024;

export interface InstallsDiffer {
  /** 이 터미널이 띄우는 것 — PATH 의 첫 설치본. */
  running: ClaudeInstall;
  /** 버전이 다른 첫 설치본. */
  other: ClaudeInstall;
}

/** 알릴 일인가 — 띄우는 것과 버전이 **읽혔고 다른** 설치본이 있을 때만. 못 읽은 버전은 다르다고 세지 않는다. */
export function installsDiffer(list: readonly ClaudeInstall[]): InstallsDiffer | null {
  const [running, ...rest] = list;
  if (!running?.version) return null;
  const other = rest.find((i) => i.version !== null && i.version !== running.version);
  return other ? { running, other } : null;
}

/** 같은 꼴은 앱이 떠 있는 동안 한 번만 — 「다음」 을 누를 때마다 같은 말을 듣지 않게. 고치면 꼴이 바뀌어 다시 본다. */
const told = new Set<string>();

export function __resetInstallsToldForTests(): void {
  told.clear();
}

async function warnIfInstallsDiffer(path: string): Promise<void> {
  // 못 읽으면 조용히 — 알림은 덤이고, 터미널은 이미 claude 를 띄웠다.
  const list = await hooksApi.installs(path).catch(() => [] as ClaudeInstall[]);
  const differ = installsDiffer(list);
  if (!differ) return;
  const key = list.map((i) => `${i.path}@${i.version ?? ""}`).join("|");
  if (told.has(key)) return;
  told.add(key);
  toast.warning(
    t("terminal.installsDiffer", {
      path: differ.running.path,
      version: differ.running.version ?? "",
      otherPath: differ.other.path,
      otherVersion: differ.other.version ?? "",
    }),
    { durationMs: 15000 },
  );
}

/** 첫머리에서 PATH 표지를 꺼내 설치본을 묻고, 표지를 뺀 첫머리를 돌려준다. 표지가 (아직) 없으면 그대로. */
export function takePathMark(head: string): string {
  const mark = PATH_MARK.exec(head);
  if (!mark) return head;
  if (mark[1]) void warnIfInstallsDiffer(mark[1]);
  return head.replace(mark[0], "");
}
