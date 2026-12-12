// 일지에서 「이 대화 이어서」 (12-12, 계획 `dev-bench-20261212` #journal-resume).
//
// Claude Code 가 쓴 일지의 frontmatter 에는 그 대화의 번호가 있다(`agent.session` — `CLAUDE_CODE_SESSION_ID`).
// 누르면 터미널 화면에 새 세션을 열고 그 프로젝트 폴더에서 `claude --resume <번호>` 로 그 대화를 다시 연다.
// 번호는 셸 글이 아니라 환경 변수(`OCULPM_RESUME`)로 가고, 여기와 백엔드(`terminal_env::is_conversation_id`)가 같은
// 사례표(`src-tauri/src/terminal_resume_cases.json`)로 꼴을 엄격히 본다 — 여기서 걸리면 단추가 서지 않는다.
//
// xterm 은 무겁다 — 일지 화면의 첫 청크에 싣지 않게 저장소를 누를 때 지연 로드한다(`runPrompt.ts` 와 같은 길).

import type { AgentRef } from "@/lib/bindings";
import { NAV_BUS } from "@/lib/navRegistry";

/** Claude 대화 번호 — `8-4-4-4-12` 의 16진수 36자(UUID). 앞뒤 공백도 받지 않는다. */
const CONVERSATION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 번호의 문 — 길이와 꼴. `$` 가 줄 끝 앞의 줄바꿈 하나를 받아 주지 않게 길이를 따로 본다. */
export function isConversationId(id: string): boolean {
  return id.length === 36 && CONVERSATION_ID.test(id);
}

/**
 * 이 일지에서 이을 수 있는 대화 번호 — Claude Code 가 쓴 일지이고(`agent.id`), 번호가 UUID 꼴일 때만. 아니면
 * `null`(단추를 숨긴다). 다른 에이전트의 세션 번호는 `claude --resume` 이 열 수 없다.
 */
export function conversationOf(agent: Pick<AgentRef, "id" | "session"> | null | undefined): string | null {
  if (agent?.id !== "claude-code") return null;
  const id = agent.session ?? "";
  return isConversationId(id) ? id : null;
}

/** 새 세션에서 그 대화를 잇고 터미널 화면으로 간다. 세션을 못 열면 던진다 — 부른 쪽이 까닭을 알린다. */
export async function resumeConversationInTerminal(projectId: number, id: string): Promise<void> {
  if (!isConversationId(id)) throw new Error("not a conversation id");
  const { openTerm } = await import("./termStore");
  await openTerm(projectId, null, null, false, null, id);
  window.dispatchEvent(new CustomEvent(NAV_BUS.setView, { detail: "terminal" }));
}
