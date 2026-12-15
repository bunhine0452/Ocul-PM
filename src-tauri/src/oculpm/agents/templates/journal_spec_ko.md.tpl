<!-- template_version: 6 -->
# 일지·플랜 파일 규격 (ocul-pm)

> 이 파일은 ocul-pm 이 관리합니다 (직접 편집 금지 — 앱 업그레이드 시 갱신됨).
> 마스터 규칙(`AGENTS.md` §3)이 가리키는 on-demand 규격서입니다 — **MCP 도구(`journal_write`·`plan_update`·`plan_create`)가 없을 때만** 읽으세요. 도구가 있으면 경로·frontmatter·헤더 순서·plan-log 는 서버가 보장하고, 항목 더하기·결정·판정만 남기기도 `plan_update`(`add`·`decision`·`verdict`)가 합니다 — 이 아래를 손으로 따라 하지 마세요.

## 일지

경로 `.oculpm/journal/{YYYYMMDD}/{TypeFolder}/{HHMM}_{type}_{slug}.md` — workday/시각은 OS 로컬 그대로(묻지 말 것) · TypeFolder = `Bugs`|`Features_to_add`|`Errors`|`Refactors`|`Chores` · type = bug|feature|error|refactor|chore (⚠ 커밋 타입 `fix`·`feat` 가 **아니다** — 폴더도 `Fix/` 가 아니라 `Bugs/`) · slug = ASCII kebab ≤40자.

frontmatter 필수: `schema_version: 1` · `type` · `slug` · `status`(planned|in_progress|done|abandoned) · `created_at`(⚠ tz offset 반드시 `+09:00` 형태 — `Z`/`+0900` 금지) · `session_id`(없으면 `"manual-<workday>-HHMMSS"`) · `agent`(⚠ id/version 키의 **mapping**, 문자열 금지 — id 는 네 에이전트 id(claude-code/cursor/gemini-cli/…), version 은 네 모델명) · `language`(ko|en) · `verified_by_user: false` · `files_touched`(⚠ `[{path, op}]` — op 는 create|update|delete|rename|correct enum · path 에 `[` `]` `{` `}` `:` `#` 가 있으면 **반드시 따옴표**: `{ path: "app/[locale]/page.tsx", op: update }`) · `related: []`(이으면 `[{ref, kind}]` — ref 는 `.oculpm/journal/` 기준 경로, kind 는 blocks|blocked_by|followup|duplicate|supersedes) · `tags: []`. 선택: `difficulty`(verylow~superhigh), `updated_at`.

과거 일지의 결정을 뒤집었으면 새 일지에 `{ref: <옛 일지>, kind: supersedes}` 를 적고, **그 옛 일지의 `related` 에도** `{ref: <새 일지>, kind: superseded_by}` 한 건을 더한다 — 「기존 일지 수정 금지」의 유일한 예외이고, 그 한 건 말고는 건드리지 않는다 (도구는 이것을 대신 해 준다). 검색이 그 표시로 옛 결정을 뒤로 보낸다.

본문: 첫 줄 `[x] 영역: 무엇을 했다` 체크박스 — 제목은 영역 포함 40자 안 한 문장(예: `터미널: Claude 상태를 안다`). 영역(1~12자)은 이 프로젝트가 이미 쓰는 말을 다시 쓰고 `tags` 첫 칸에도 적는다. 줄표(—)로 두 문장을 잇지 않는다(자세한 것은 본문에). `journal_write` 는 이 형식이 아니면 받지 않는다. 강제 헤더 순서 — bug/error `## 발생 원인`→`## 해결 방법` · refactor `## 동기`→`## 변경 요약` · feature `## 추가 기능`→`## 동작 흐름` · chore 자유. 공통 끝: `## 검증`(필수, 1~3줄 — **네가 아닌 것**이 말하게: 돌린 명령과 그 **결과 끝 줄**(N passed · exit 0)·실측. 명령 이름만도, 「확인했다」도 증거가 아니다. 못 돌렸으면 그렇게 적는다. 그 안의 선택 줄 `미확인: <확인 못 한 것>`(하나에 한 줄) — 확인 못 한 것은 문장 속에 숨기지 말고 이 줄로. 앱은 이 줄을 「사람이 볼 것」 으로 따로 세운다) · `## 메모`(선택).

커밋: 사용자가 커밋을 맡겼을 때만 — 커밋 문구 끝 트레일러 묶음(마지막 빈 줄 뒤의 `키: 값` 줄들)에 `Ocul-Journal: .oculpm/journal/{YYYYMMDD}/{TypeFolder}/{파일}.md` 한 줄(일지가 여럿이면 줄도 여럿). PR 영수증이 이 줄로 커밋과 일지를 잇는다.

예시가 필요하면 같은 type 의 최근 일지 1~2개를 직접 읽으세요 — 실제 데이터가 가장 좋은 표본입니다.

## 플랜 (`.oculpm/planner/<plan_id>.md`)

갱신: 항목 글리프 한 글자만 바꾸고, 하단 `<!-- oculpm:plan-log begin v1 -->` 표에 **한 줄 append** (기존 행 수정 금지):
`| <ISO 시각+offset> | #항목id | <네 agent.id 그대로> | 이전→새 글리프 (신규 항목은 →☐) | <방금 쓴 일지 상대경로> | 짧은 메모 |` — 셀 안의 `|` 는 `\|`. 확인 명령을 돌린 결과는 메모를 `판정 ✓ <결과 끝 줄>` 또는 `판정 ✗ <결과 끝 줄>` 로 시작하고, 끝에 돌린 OS 를 ` · mac` · ` · windows` · ` · linux` 중 하나로 붙인다(`plan_update` 는 알아서 붙인다) — 다른 OS 에서 받은 ✓ 는 이 기기의 ✓ 가 아니다. 상태를 안 바꾸고 판정만 남기는 행은 항목 칸 `—`, 변화 칸 빈칸.

규칙: `{#id}` 와 managed block 경계는 보존 · 항목은 한 줄 — `{#id}` 를 줄 *끝* 에 두고 줄바꿈 금지(둘째 줄의 `{#id}` 는 파서가 못 읽음) · 새 항목엔 안정적 영어 kebab id · 중첩은 최대 1단계(두 칸 들여쓴 `  - [ ] 하위 {#id}`, 부모 글리프는 하위 롤업) · 일지 내용을 복붙하지 말고 일지 열로 참조 · `archived:` 마커 줄은 손대지 말 것 · 현재 상태는 본문 글리프가 정답, 로그는 이력.

닫기: 미완(`[ ]`·`[~]`·`[!]`)이 남은 plan 을 `status: done` 으로 닫지 말 것 — 남은 항목을 살아 있는 plan 으로 **옮긴 뒤** 닫는다 (접힌 plan 의 미완은 유실된다).

결정: 그 plan 의 `## 결정` 섹션에 `### Decision N — 제목 {#id}` 블록 — 다음 줄 `잠금 YYYY-MM-DD · <agent.id>`, 근거, `영향: #항목id`. plan-log 에 그 id 로 한 줄.

새 plan: YAML frontmatter(`oculpm_plan: v1` · `id`(파일명과 동일 kebab) · `title`(따옴표) · `status: active` · `created`/`updated` · `owner`(네 agent.id)) → `**완료 조건:** …` · `**확인 명령:** …` 한 줄씩 → `## Phase 제목 {#id}` 헤딩(글리프 없음 — 진척은 하위 롤업) → `- [ ] 항목 {#id}` 줄(항목 제목 40자 안) → 빈 `<!-- oculpm:plan-log begin v1 -->`…`<!-- oculpm:plan-log end -->` 블록.
