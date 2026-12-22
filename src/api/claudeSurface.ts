/**
 * `claudeSurface` — Claude Code 표면(훅 신호·기다림·질문·설치 상태) 커맨드의
 * 단일 래퍼.
 *
 * 새 파일들이 `bindings.ts` 를 직접 부르지 않도록 여기로 모았다 (완성도 라운드
 * Phase 4 의 `call` 규약 — `lint:bindings` 가 게이트). 봉투(`{status}`)를 풀어
 * 값을 돌려주고, 실패는 `ApiError` 하나로 접는다: 화면은 `catch (e)` 하나에
 * `tError(toAppError(e))`.
 *
 * 스킬·규칙·승격 후보·발동 원장·스택 감지 래퍼는 4.0 에서 스킬·규칙 화면과 함께 걷었다.
 */

import { commands, events } from "@/lib/bindings";
import { call, subscribe, type Envelope } from "@/api/invoke";
import type {
  AgentLinkHealth,
  ClaudeBlocked,
  ClaudeInstall,
  ClaudeQuestion,
  ClaudeWaiting,
  JournalMissingSignal,
  ClaudePluginStatus,
  ClaudeTheme,
  ClaudeThemeOutcome,
  RedGreen,
  UnreportedActionSignal,
  UnseenClaimSignal,
} from "@/lib/bindings";

const unwrap = <T,>(command: string, p: Promise<Envelope<T>>) => call<T>(command, p);

/**
 * SessionEnd 훅이 남긴 "일지 없이 끝난 세션" 신호 ({#card-unhide} ·
 * {#retro-standing-line}). 무엇을 해소로 볼지의 **판정은 백엔드 소유**라
 * (mtime 근사 → 세션 귀속으로 교체 예정) 화면은 행 수만 읽는다.
 */
export const hooksApi = {
  journalMissing: (projectId: number, days: number) =>
    unwrap<JournalMissingSignal[]>(
      "journal_missing_signals",
      commands.journalMissingSignals(projectId, days),
    ),

  /**
   * 검증 칸에 적힌 명령을 그 대화의 실행 기록에서 못 찾은 일지 — Stop 훅의 증거 대조가 짚었고 아직
   * 고쳐지지 않은 것(`verdict::claims`). 못 읽으면 빈 목록 — 이 줄 하나가 오늘 화면을 막지 않는다.
   */
  claimsUnseen: async (projectId: number, days: number): Promise<UnseenClaimSignal[]> => {
    try {
      const list = await unwrap<UnseenClaimSignal[]>("claims_unseen", commands.claimsUnseen(projectId, days));
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  },

  /**
   * 대화가 한 큰 행동(밀어 올림 · 지움 · 배포 · 머지 …)을 그 대화의 일지 어디에도 적지 않은 일지 — Stop 훅이 짚었고 아직
   * 고쳐지지 않은 것(`verdict::actions`). 증거 대조의 반대 방향이다. 못 읽으면 빈 목록.
   */
  actionsUnreported: async (projectId: number, days: number): Promise<UnreportedActionSignal[]> => {
    try {
      const list = await unwrap<UnreportedActionSignal[]>("actions_unreported", commands.actionsUnreported(projectId, days));
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  },

  /**
   * 일지 하나의 빨강 → 초록 — 같은 확인 명령이 그 대화 안에서 실패한 뒤 통과했으면 그 명령과 두 시각(명령 원장,
   * `verdict::red_green`). 판정 줄과는 무관한 사실이다. 없거나 못 읽으면 `null` — 칩이 안 설 뿐이다.
   */
  redGreen: async (projectId: number, relativePath: string): Promise<RedGreen | null> => {
    try {
      return (await unwrap<RedGreen | null>("journal_red_green", commands.journalRedGreen(projectId, relativePath))) ?? null;
    } catch {
      return null;
    }
  },

  /**
   * 바깥(앱 밖) 터미널의 Claude 가 사람을 기다린다 — 플러그인 Notification 훅이 인박스에 남긴 것을
   * 워처가 세션별로 든다 (#notify-hook). 봉투 없이 배열을 준다 — 배열이 아니면 빈 목록으로 접는다.
   */
  waiting: async (projectId: number): Promise<ClaudeWaiting[]> => {
    const list: unknown = await commands.claudeWaiting(projectId);
    return Array.isArray(list) ? (list as ClaudeWaiting[]) : [];
  },
  /** 「알았어요」 — 그 기다림을 지운다 (바깥 터미널이라 앱 안에서 갈 곳이 없다). */
  dismissWaiting: (projectId: number, sessionId: string): Promise<void> => commands.claudeWaitingDismiss(projectId, sessionId),
  /** 어느 프로젝트의 기다림이 바뀌었다. */
  onWaitingChanged: (cb: (projectId: number) => void) => subscribe(events.claudeWaitingChanged, (p) => cb(p.project_id)),

  /**
   * 자동 모드가 막은 행동들 — 플러그인 PermissionDenied 훅이 인박스에 남긴 것 (11-22 #auto-blocked). 최근 것부터.
   * 그때 Claude 는 멈추지 않으니 기다림이 아니다 — 사람이 나중에 볼 예외다. 봉투 없이 배열을 준다.
   */
  blocked: async (projectId: number): Promise<ClaudeBlocked[]> => {
    const list: unknown = await commands.claudeBlocked(projectId);
    return Array.isArray(list) ? (list as ClaudeBlocked[]) : [];
  },
  /** 「알았어요」 — 이 프로젝트의 막힌 행동을 전부 지운다 (한 줄에 「N건」 으로 서므로 함께). */
  dismissBlocked: (projectId: number): Promise<void> => commands.claudeBlockedDismiss(projectId),
  /** 어느 프로젝트의 막힌 행동이 바뀌었다. */
  onBlockedChanged: (cb: (projectId: number) => void) => subscribe(events.claudeBlockedChanged, (p) => cb(p.project_id)),

  /** Claude 가 앱에 물은 질문들 (MCP ask_user, #ask-user) — 오래된 것부터. */
  questions: (projectId: number) =>
    unwrap<ClaudeQuestion[]>("claude_questions", commands.claudeQuestions(projectId)),
  /** 답한다 — 기다리던 ask_user 가 그 답을 Claude 에게 돌려준다. */
  answerQuestion: (projectId: number, id: string, answer: string) =>
    unwrap<null>("claude_question_answer", commands.claudeQuestionAnswer(projectId, id, answer)),
  /** 어느 프로젝트의 질문이 바뀌었다(물음 · 답함 · 거둠). */
  onQuestionsChanged: (cb: (projectId: number) => void) => subscribe(events.claudeQuestionsChanged, (p) => cb(p.project_id)),

  /**
   * 에이전트와 이어졌는가 (11-23) — 이 기기의 Claude Code 흔적(`claude_seen`)과 이 프로젝트의 마지막 훅 신호 시각.
   * 시작 창은 `null`(프로젝트 없음), 설정의 「일지가 안 와요」 진단은 프로젝트와 함께. 파일만 본다.
   */
  linkHealth: (projectId: number | null) =>
    unwrap<AgentLinkHealth>("agent_link_health", commands.agentLinkHealth(projectId)),

  /** 셸의 PATH 에 claude 가 몇 벌이고 각각 무슨 판인가 (12-22) — PATH 순서대로, 첫 것이 셸이 띄우는 것. 파일만 본다. */
  installs: (path: string) => unwrap<ClaudeInstall[]>("claude_installs", commands.claudeInstalls(path)),
};

/**
 * Claude Code 플러그인의 설치 상태 (v3-surface {#plugin-onboarding}). 설계상 **놓칠 수는
 * 있어도 오탐은 없다** — 그래서 거짓을 "미설치" 가 아니라 "못 찾음" 으로 읽어야 한다
 * (commands/mcp.rs).
 *
 * `claude_plugin_status` 는 2026-10-27 부터 봉투를 쓴다(프로젝트 루트를 DB 에서 읽어
 * 판 드리프트를 판정하므로). 실패는 미설치가 아니라 「모름」이다.
 */
export const claudeInstallApi = {
  /**
   * `projectId` 를 주면 **그 프로젝트에 적용되는** 플러그인 판(프로젝트 스코프 →
   * 사용자 스코프)과 앱이 든 판의 차이(`behind`)까지 온다. 실패는 「모름」(null).
   */
  pluginStatus: (projectId: number | null = null): Promise<ClaudePluginStatus | null> =>
    Promise.resolve()
      .then(() => unwrap<ClaudePluginStatus>("claude_plugin_status", commands.claudePluginStatus(projectId)))
      .catch(() => null),

};

/**
 * Claude Code 테마 파일 `~/.claude/themes/ocul.json` (11-15, `features/theme/claudeTheme.ts`). `~/.claude` 가
 * 없으면 아무것도 만들지 않고(`no_claude`), 내용이 같으면 쓰지 않는다(`unchanged`). 쓰지 못하면 `failed`(쓰려던
 * 자리 · OS 의 이유)로 돌아오고, `ApiError` 는 홈을 못 찾았거나 테마 모양이 틀렸을 때뿐이다.
 */
export const claudeThemeApi = {
  write: (theme: ClaudeTheme): Promise<ClaudeThemeOutcome> =>
    unwrap<ClaudeThemeOutcome>("claude_theme_write", commands.claudeThemeWrite(theme)),
};
