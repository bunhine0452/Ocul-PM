//! 판정 D 의 원장 — 데이터만. 판정과 스캐너는 `tests/egress_spawn_ledger.rs`.
//!
//! 항목 하나가 "이 함수가 이것을 띄운다, 그리고 그것은 나가는가" 의 답이다. 새 기동
//! 자리를 붙이면 판정 D1·D2 가 여기로 보낸다.

use super::{Fixtures, Launch, Reach};

// ─────────────────────────────────────────────────────────────────────────────
// 원장 — 출시 코드 (D1)
// ─────────────────────────────────────────────────────────────────────────────

const GIT_LOCAL: &str = "git 로컬 하위 명령만 — 네트워크 하위 명령(push·fetch·pull·clone·ls-remote·submodule)은 egress_spawn_ledger.rs 의 git_stays_local_only 가 git 에 닿는 파일 전부에서 막는다. 부분 클론(promisor)의 지연 fetch 는 git::safe 가 GIT_NO_LAZY_FETCH=1 로 끈다(2.44 미만 git 은 이 변수를 모른다).";

pub(super) const APP_LAUNCHES: &[Launch] = &[
    // ── 송출 가능 ──
    Launch {
        path: "commands/external_editor.rs",
        func: "open_url",
        call: "std_cmd(\"open\")",
        reach: Reach::Network("open_url 의 스킴 가드 — http/https/mailto 만, OS 브라우저가 연다"),
        reason: "macOS — 링크를 기본 브라우저에 넘긴다. 앱이 보내는 것이 아니라 사용자의 브라우저가 연다 (egress_inventory A 의 같은 파일 사유).",
    },
    Launch {
        path: "commands/external_editor.rs",
        func: "open_url",
        call: "std_cmd(\"xdg-open\")",
        reach: Reach::Network("open_url 의 스킴 가드 — http/https/mailto 만, OS 브라우저가 연다"),
        reason: "Linux — 위와 같다. 인자는 셸을 거치지 않고 그대로 넘긴다.",
    },
    Launch {
        path: "commands/external_editor.rs",
        func: "open_url",
        call: "shell_open(std::ffi::OsStr::new(trimmed))",
        reach: Reach::Network("open_url 의 스킴 가드 — http/https/mailto 만, OS 브라우저가 연다"),
        reason: "Windows — cmd 를 거치지 않고 ShellExecute(opener) 로. `cmd /C start` 는 쿼리의 `&` 뒤를 명령으로 실행했었다.",
    },
    Launch {
        path: "terminal.rs",
        func: "shell_command",
        call: "CommandBuilder::new(&shell)",
        reach: Reach::Network("사용자가 터미널 탭에서 연 세션 — 친 명령, 「다음」 · 잇기 · 「이 대화 이어서」 가 셸에 넘기는 claude 한 줄, 또는 사용자가 확인 창에서 전문을 보고 누른 계획의 확인 명령 한 줄"),
        reason: "앱 안 터미널의 셸(macOS·Linux, $SHELL -l) — portable-pty 가 앱 프로세스 안에서 띄운다. 사용자가 치는 것이 무엇이든 돈다. 앱이 스스로 시키는 것은 사용자가 누른 단추의 줄뿐이다: 「다음」 실행의 `claude \"$OCULPM_PROMPT\"`, 끝난 · 끊긴 대화를 잇는 `claude --continue`, 일지의 「이 대화 이어서」 가 그 일지에 적힌 Claude 대화 번호(UUID 꼴만, 환경 변수 `OCULPM_RESUME`)로 여는 `claude --resume \"$OCULPM_RESUME\"`(2026-12-12, 같은 기동 자리), 그리고 계획의 「셸에서 돌리기」 — 확인 창에 전문(기계 글씨)과 폴더를 보이고 사용자가 「돌리기」 를 눌러야만 그 계획의 확인 명령 한 줄을 프로젝트 폴더의 새 셸 세션에서 돌린다(2026-11-15, 같은 기동 자리 · 새 자식 프로세스 자리 없음). 둘 다 쳐 넣지 않고 `$SHELL -l -i -c` 의 인자로 넘긴다(rc 의 질문이 먹지 않게, terminal_env.rs) — 확인 명령 한 줄은 환경 변수 `OCULPM_CHECK` 로 가고 셸이 `eval` 로 그 글만 따로 읽는다(앱이 붙인 줄과 섞이지 않게). 스크립트에 앱이 더하는 것은 셸 안의 일뿐이다: Ctrl+C 뒤 로그인 셸로 돌아오는 트랩, Ctrl+Z 로 멈춘 작업을 되돌리는 fg. 인자로 못 받는 셸(nushell 등)만 예전처럼 쳐 넣는다. 맞바꾼 것: rc 가 다른 프로그램을 exec 하면(tmux 자동 시작) 그 인자는 돌지 않는다 — 앱이 시키는 줄이 줄 뿐 늘지 않는다.",
    },
    Launch {
        path: "terminal.rs",
        func: "shell_command",
        call: "CommandBuilder::new(pwsh)",
        reach: Reach::Network("사용자가 터미널 탭에서 연 세션 — 친 명령, 「다음」 · 잇기 · 「이 대화 이어서」 가 셸에 넘기는 claude 한 줄, 또는 사용자가 확인 창에서 전문을 보고 누른 계획의 확인 명령 한 줄"),
        reason: "Windows — 위와 같다. PATH 에 PowerShell 7(`pwsh.exe`)이 있으면 그 전체 경로로 띄운다(사용자의 PowerShell 7 프로필이 읽히게, 2026-11-10). 앱이 시키는 것은 `-NoExit -Command` 로 넘기는 줄뿐 — `claude $env:OCULPM_PROMPT`, `claude --continue`, 일지의 「이 대화 이어서」 의 `claude --resume $env:OCULPM_RESUME`(2026-12-12), 또는 사용자가 확인 창에서 「돌리기」 를 누른 계획의 확인 명령 한 줄(2026-11-15).",
    },
    Launch {
        path: "terminal.rs",
        func: "shell_command",
        call: "CommandBuilder::new(\"powershell.exe\")",
        reach: Reach::Network("사용자가 터미널 탭에서 연 세션 — 친 명령, 「다음」 · 잇기 · 「이 대화 이어서」 가 셸에 넘기는 claude 한 줄, 또는 사용자가 확인 창에서 전문을 보고 누른 계획의 확인 명령 한 줄"),
        reason: "Windows — 위와 같다(pwsh 가 없을 때의 Windows PowerShell 5.1, `-NoExit -Command` 의 `claude $env:OCULPM_PROMPT` 또는 사용자가 확인 창에서 누른 계획의 확인 명령 한 줄 — 5.1 은 `&&` 를 모르니 그렇게 이은 확인 명령은 구문 오류를 보이고 셸로 남는다).",
    },
    // ── 창구 ──
    Launch {
        path: "proc.rs",
        func: "std_cmd",
        call: "Command::new(path)",
        reach: Reach::Relay,
        reason: "프로세스 생성 단일 창구 — Windows 에서 PATHEXT 로 찾은 배치 파일의 전체 경로. 부르는 쪽이 전부 이 원장에 있다.",
    },
    Launch {
        path: "proc.rs",
        func: "std_cmd",
        call: "Command::new(program)",
        reach: Reach::Relay,
        reason: "프로세스 생성 단일 창구 — 부르는 쪽이 준 이름 그대로. 부르는 쪽이 전부 이 원장에 있다.",
    },
    Launch {
        path: "proc.rs",
        func: "tokio_cmd",
        call: "std_cmd(program)",
        reach: Reach::Relay,
        reason: "비동기 창구 — std_cmd 를 tokio 의 Command 로 옮길 뿐이다. 부르는 쪽이 전부 이 원장에 있다.",
    },
    Launch {
        path: "commands/open_native.rs",
        func: "shell_open",
        call: "tauri_plugin_opener::open_url(target.to_string_lossy(), …)",
        reach: Reach::Relay,
        reason: "Windows 의 OS 기본 처리기 위임(ShellExecuteExW) — URL 이든 로컬 경로든 부르는 쪽(open_url·open_native)이 정하고, 각자 이 원장에 있다.",
    },
    // ── 로컬 ──
    Launch {
        path: "git/safe.rs",
        func: "cmd",
        call: "std_cmd(\"git\")",
        reach: Reach::Local,
        reason: GIT_LOCAL,
    },
    Launch {
        path: "git/safe.rs",
        func: "read_local_config",
        call: "std_cmd(\"git\")",
        reach: Reach::Local,
        reason: "`git config --list --show-scope -z` — 저장소 설정을 읽어 필터·드라이버를 끈다. 원격에 닿지 않는다.",
    },
    Launch {
        path: "commands/external_editor.rs",
        func: "open_file_with",
        call: "spawn_detached(&cmd_str)",
        reach: Reach::Local,
        reason: "설정이 「직접 입력」일 때만 — 사용자가 적은 편집기 명령줄에 secure_join 으로 가둔 프로젝트 파일 경로를 끼워 띄운다 (자동 · VS Code · Cursor · 기본 앱은 open_native).",
    },
    Launch {
        path: "commands/external_editor.rs",
        func: "spawn_editor_cli",
        call: "std_cmd(&cli)",
        reach: Reach::Local,
        reason: "설정이 VS Code · Cursor(또는 자동으로 그것을 찾음)일 때 — 그 앱 번들 안(비-mac 은 PATH)의 `code` · `cursor` 도구에 `<프로젝트 폴더> [-g] <파일>` 을 셸 없이 넘겨 그 프로젝트의 편집기 창으로 연다. 도구는 이미 떠 있는 편집기에 로컬 IPC 로 넘기고 끝난다.",
    },
    Launch {
        path: "commands/external_editor.rs",
        func: "shell_command",
        call: "std_cmd(\"sh\")",
        reach: Reach::Local,
        reason: "편집기 명령줄을 `sh -c` 로 — 명령줄은 사용자의 설정이고 여는 것은 로컬 파일이다(open_in_editor).",
    },
    Launch {
        path: "commands/external_editor.rs",
        func: "shell_command",
        call: "std_cmd(\"cmd\")",
        reach: Reach::Local,
        reason: "Windows 의 같은 자리 — `cmd /C` 로 편집기 명령줄을 띄운다.",
    },
    Launch {
        path: "commands/external_editor.rs",
        func: "reveal_path",
        call: "std_cmd(\"open\")",
        reach: Reach::Local,
        reason: "macOS `open -R` — 프로젝트 파일(reveal_in_file_manager) · 터미널의 그림 파일(terminal_image_reveal)을 Finder 에서 선택한 채로.",
    },
    Launch {
        path: "commands/external_editor.rs",
        func: "reveal_path",
        call: "std_cmd(\"xdg-open\")",
        reach: Reach::Local,
        reason: "Linux — 그 파일의 부모 폴더를 파일 관리자로 연다.",
    },
    Launch {
        path: "commands/external_editor.rs",
        func: "reveal_path",
        call: "tauri_plugin_opener::reveal_item_in_dir(abs)",
        reach: Reach::Local,
        reason: "Windows — 탐색기에서 선택(SHOpenFolderAndSelectItems). 로컬 경로다.",
    },
    Launch {
        path: "commands/external_editor.rs",
        func: "quick_look_file",
        call: "std_cmd(\"qlmanage\")",
        reach: Reach::Local,
        reason: "macOS 훑어보기 — 로컬 파일 미리보기.",
    },
    Launch {
        path: "commands/open_native.rs",
        func: "open_native",
        call: "std_cmd(\"open\")",
        reach: Reach::Local,
        reason: "로그 폴더·일지 파일을 OS 기본 앱으로 — 로컬 경로. 편집기 열기(open_file_with)는 `vscode://file/<로컬 경로>` · `cursor://file/…` 주소도 넘긴다 — 깔린 편집기가 받는 로컬 주소이고 스킴은 코드에 박힌 둘뿐이다.",
    },
    Launch {
        path: "commands/open_native.rs",
        func: "open_native",
        call: "std_cmd(\"xdg-open\")",
        reach: Reach::Local,
        reason: "Linux — 위와 같다.",
    },
    Launch {
        path: "commands/open_native.rs",
        func: "open_native",
        call: "shell_open(path.as_os_str())",
        reach: Reach::Local,
        reason: "Windows — 위와 같은 대상을 ShellExecute 로.",
    },
    Launch {
        path: "main.rs",
        func: "reexec_with_malloc_tuning",
        call: "std_cmd(exe)",
        reach: Reach::Local,
        reason: "macOS — 자기 자신을 MallocLargeCache=0 으로 다시 exec 한다.",
    },
    Launch {
        path: "pid.rs",
        func: "exe_name",
        call: "std_cmd(\"ps\")",
        reach: Reach::Local,
        reason: "`ps -o comm= -p <pid>` — 락을 쥔 프로세스의 이름(사람에게 보여 줄 표시용).",
    },
];

// ─────────────────────────────────────────────────────────────────────────────
// 원장 — 테스트 범위 (D2)
// ─────────────────────────────────────────────────────────────────────────────

/// 테스트 범위의 기동 자리 — 파일별 사유 하나에 `(함수, 띄우는 것)` 전부.
/// 출시되는 앱에서 돌지 않는다는 것은 이 표의 주장이 아니라 스캐너의 판정이다.
pub(super) const TEST_LAUNCHES: &[Fixtures] = &[
    (
        "terminal_tests.rs",
        "앱 안 터미널의 진짜 PTY 왕복 — /bin/sh 가 읽은 한 줄(한글)을 되돌려 주고 종료 코드 3 으로 끝나는지. 기기 밖에 닿지 않는다.",
        &[("pty_round_trip_output_input_and_exit", "CommandBuilder::new(\"/bin/sh\")")],
    ),
    (
        "terminal_tests.rs",
        "앱 안 터미널의 상태 신호(OSC 7501) 왕복 — /bin/sh 가 탐침을 보내고 받은 답을 확인한 뒤 상태 보고를 찍는다. 기기 밖에 닿지 않는다.",
        &[(
            "program_status_probe_is_answered_and_reports_become_the_session_status",
            "CommandBuilder::new(\"/bin/sh\")",
        )],
    ),
    (
        "terminal_tests.rs",
        "앱 끄기 전 묻기 — 대화형 /bin/sh 를 세션으로 띄워 빈 셸은 안 묻고, sleep 이 앞에 서면 묻는지 본다. 기기 밖에 닿지 않는다.",
        &[("quitting_asks_only_while_a_session_runs_and_not_twice_in_a_row", "CommandBuilder::new(\"/bin/sh\")")],
    ),
    (
        "terminal_tests.rs",
        "업데이트 뒤 잇기 — /bin/sh 가 읽은 한 줄이 `claude --continue` 인지 되돌려 본다(claude 를 띄우지 않는다). 기기 밖에 닿지 않는다.",
        &[("a_resumed_session_types_claude_continue", "CommandBuilder::new(\"/bin/sh\")")],
    ),
    (
        "terminal_tests.rs",
        "업데이트 전 세기 — 대화형 /bin/sh 세 개에서 sleep 이 앞에 서면 도는 세션 · claude 세션으로 세는지 본다. 기기 밖에 닿지 않는다.",
        &[(
            "busy_all_counts_every_window_and_only_claude_sessions_are_resumable",
            "CommandBuilder::new(\"/bin/sh\")",
        )],
    ),
    (
        "terminal_tests.rs",
        "위의 Windows 짝 — 의사 콘솔(ConPTY)의 cmd 세 개에서 빈 셸은 안 세고, `ping 127.0.0.1` 을 띄운 셸은 도는 세션 · claude 세션으로 세는지 본다. 루프백만 — 기기 밖에 닿지 않는다.",
        &[("windows_busy_counts_running_programs_not_idle_shells", "CommandBuilder::new(\"cmd.exe\")")],
    ),
    (
        "terminal_tests.rs",
        "Windows 자식 프로세스 탐침 — `ping -n 6 127.0.0.1` 을 자식으로 띄워 「자식 있음」, ping 자신은 콘솔 호스트만 있어 「없음」 인지 본다. 루프백만 — 기기 밖에 닿지 않는다.",
        &[("windows_child_probe_sees_children_but_not_console_hosts", "std_cmd(\"ping\")")],
    ),
    (
        "terminal_tests.rs",
        "묶어 보내기 속 상태 순서 — /bin/sh(Windows 는 cmd.exe)가 출력 · 상태 보고 · 출력을 찍고, 웹뷰로 가는 순서가 그대로인지 본다. 기기 밖에 닿지 않는다.",
        &[
            ("status_events_keep_their_place_between_coalesced_output", "CommandBuilder::new(\"/bin/sh\")"),
            ("status_events_keep_their_place_between_coalesced_output", "CommandBuilder::new(\"cmd.exe\")"),
        ],
    ),
    (
        "terminal_tests.rs",
        "Windows 스냅숏 한 번 — ConPTY 의 cmd 세션들에 목록 · 개요 · 세기를 물어도 프로세스 스냅숏이 한 번만 찍히는지 본다. 기기 밖에 닿지 않는다.",
        &[("windows_one_process_snapshot_serves_every_session_and_call", "CommandBuilder::new(\"cmd.exe\")")],
    ),
    (
        "terminal_tests.rs",
        "Windows 우선순위 양보 — `ping -n 6 127.0.0.1` 을 띄워 「보통 이하」 로 내린 뒤 GetPriorityClass 로 확인한다. 루프백만 — 기기 밖에 닿지 않는다.",
        &[("windows_terminal_shell_yields_to_ui", "std_cmd(\"ping\")")],
    ),
    (
        "terminal_tests.rs",
        "터미널 시험의 `/bin/sh -c <script>` 한 자리 — 쓰기 줄 · 닫기 · 흐름 · 제목 · 종 · Codex 잇기 · 환경 시험(terminal_io.rs · terminal_env.rs · window/attention.rs 가 부른다)이 printf · sleep · cat · stty · trap 만 돌린다. 쳐 넣는 줄 시험(terminal_launch_tests.rs) 하나는 이 자리로 `exec /bin/tcsh -f -c` 를 띄워 tcsh 의 printf 로 임시 파일에 쓰는 한 줄만 돌린다(tcsh 가 있는 기계에서만). 기기 밖에 닿지 않는다.",
        &[("sh", "CommandBuilder::new(\"/bin/sh\")")],
    ),
    (
        "terminal_env.rs",
        "셸 환경 시험 — 부모 환경을 꾸미려고 명령을 만들기만 하고 띄우지 않는다(`parent`). 「다음」 실행 줄 시험은 한 글자를 묻는 .zshrc 를 둔 임시 ZDOTDIR 로 /bin/zsh 를 띄워 PATH 맨 앞의 가짜 claude(받은 인자를 임시 파일에 적는 sh 스크립트)가 프롬프트를 받는지 본다 — 진짜 claude 는 돌지 않는다. 확인 명령 줄 시험도 같은 임시 ZDOTDIR 의 /bin/zsh 에서 셸 내장 printf · print 로 임시 파일에 쓰는 줄만 돌린다. 기기 밖에 닿지 않는다.",
        &[
            ("parent", "CommandBuilder::new(\"sh\")"),
            ("the_next_line_survives_an_rc_file_that_asks_a_question", "CommandBuilder::new(zsh)"),
            ("a_check_line_runs_as_written_and_a_shell_stays", "CommandBuilder::new(zsh)"),
        ],
    ),
    (
        "terminal_launch_tests.rs",
        "실행 줄의 진짜 PTY 시험 — /bin/zsh · /bin/bash 를 앱과 같은 인자로 빈 임시 rc(ZDOTDIR · HOME)에서 띄워, 확인 명령 줄(printf · sleep · sh -c · cat · true)에 Ctrl+C · Ctrl+\\ · Ctrl+Z 를 보내거나 끝이 | · || 인 줄을 넘긴 뒤 셸이 남아 다음 줄(printf 로 임시 파일 쓰기)을 받는지 본다. 「다음」 줄은 PATH 맨 앞의 가짜 claude(sleep 하는 sh 스크립트)로 — 진짜 claude 는 돌지 않는다. 기기 밖에 닿지 않는다.",
        &[("launch", "CommandBuilder::new(shell)")],
    ),
    (
        "git/safe.rs",
        "임시 저장소에서 로컬 git — 저장소 설정이 명령을 못 돌리는지, 기한을 넘긴 자식을 죽이는지(ping·sleep). 부분 클론 시험의 원격은 같은 임시 폴더의 다른 저장소다(대조군만 거기에 닿는다).",
        &[
            ("git", "std_cmd(\"git\")"),
            ("output_kills_a_command_past_its_deadline", "std_cmd(if cfg!(windows) { \"ping\" } else { \"sleep\" })"),
            ("partial_clone_lazy_fetch_cannot_run_repo_uploadpack", "std_cmd(\"git\")"),
            ("repo_config_cannot_run_commands_through_status_or_diff", "std_cmd(\"git\")"),
        ],
    ),
    ("git/race_tests.rs", "레인(worktree 여럿에서) 시험용 임시 저장소를 만드는 로컬 git 픽스처.", &[("git", "std_cmd(\"git\")")]),
    ("git/race_include_tests.rs", "레인 준비의 `.worktreeinclude` 복사 시험용 임시 저장소(git 무시 파일 목록)를 만드는 로컬 git 픽스처.", &[("git", "std_cmd(\"git\")")]),
    ("git/authors_tests.rs", "동료 일지 시험용 임시 저장소를 만드는 로컬 git 픽스처.", &[("git", "std_cmd(\"git\")")]),
    ("git/receipt_tests.rs", "PR 영수증 시험용 임시 저장소를 만드는 로컬 git 픽스처.", &[("git", "std_cmd(\"git\")")]),
    ("git/weakened_tests.rs", "검증 약화(오늘 범위) 시험용 임시 저장소를 만드는 로컬 git 픽스처 — 「오늘」 앞의 커밋은 GIT_COMMITTER_DATE 로 세운다.", &[("git", "std_cmd(\"git\")")]),
    ("git/spawn_count_tests.rs", "git 기동 수를 재는 시험용 임시 저장소를 만드는 로컬 git 픽스처.", &[("git", "std_cmd(\"git\")")]),
    ("project_map_tests.rs", "프로젝트 지도(바뀐 횟수 · 다녀간 커밋) 시험용 임시 저장소를 만드는 로컬 git 픽스처.", &[("git", "std_cmd(\"git\")")]),
    ("git/arrived_tests.rs", "「받아 온 것」 시험용 임시 저장소를 만드는 로컬 git 픽스처 — 받아 오지 않고 리모트 가지의 reflog 를 손으로 적는다.", &[("git", "std_cmd(\"git\")")]),
    ("git/local_only_tests.rs", "「이 기기에만」 시험용 임시 저장소를 만드는 로컬 git 픽스처 — 리모트 가지는 올리지 않고 update-ref 로 세운다.", &[("git", "std_cmd(\"git\")")]),
    ("git/tests.rs", "임시 저장소를 만드는 로컬 git 픽스처.", &[("git", "std_cmd(\"git\")")]),
    ("oculpm/entry_diffs_tests.rs", "임시 저장소를 만드는 로컬 git 픽스처.", &[("git", "std_cmd(\"git\")")]),
    ("oculpm/index/tests.rs", "임시 저장소를 만드는 로컬 git 픽스처.", &[("git_in", "std_cmd(\"git\")")]),
    ("oculpm/receipts_tests.rs", "임시 저장소를 만드는 로컬 git 픽스처.", &[("git", "std_cmd(\"git\")")]),
    ("oculpm/manager/tests.rs", "임시 저장소를 만드는 로컬 git 픽스처.", &[("git", "std_cmd(\"git\")")]),
    (
        "pid.rs",
        "살아 있는 남의 pid 가 필요한 자리 — 오래 도는 자식(ping·sleep).",
        &[("long_running_child", "std_cmd(\"ping\")"), ("long_running_child", "std_cmd(\"sleep\")")],
    ),
    (
        "instance_lock.rs",
        "단일 인스턴스 판정을 자식 테스트 프로세스(자기 자신)로 — 빈 임시 세션 버스.",
        &[("run_child", "std_cmd(std::env::current_exe().unwrap())")],
    ),
    ("test_links.rs", "Windows 테스트용 폴더 정션(`mklink /J`).", &[("junction", "std_cmd(\"cmd\")")]),
    (
        "proc.rs",
        "창구 자신의 테스트 — 이름 해석·배치 파일 인용·콘솔 출력 캡처(Windows 러너의 npm 심 포함).",
        &[
            ("non_windows_passes_the_program_through", "std_cmd(\"/bin/sh\")"),
            ("non_windows_passes_the_program_through", "std_cmd(\"git\")"),
            ("non_windows_passes_the_program_through", "tokio_cmd(\"git\")"),
            ("windows_batch_shim_resolution_and_quoting", "std_cmd(&resolved)"),
            ("windows_batch_shim_resolution_and_quoting", "std_cmd(resolved)"),
            ("windows_console_child_output_is_captured", "std_cmd(\"cmd\")"),
            ("windows_npm_cmd_shim_runs_by_bare_name", "std_cmd(\"npm\")"),
            ("windows_tokio_child_output_is_captured", "tokio_cmd(\"cmd\")"),
            ("windows_unresolvable_name_is_passed_through", "std_cmd(name)"),
        ],
    ),
];

// ─────────────────────────────────────────────────────────────────────────────
// 원장 — 웹뷰 (D3)
// ─────────────────────────────────────────────────────────────────────────────

/// `(src/ 기준 경로, 그 쓰임 — 가져오는 이름까지, 분류, 사유)`.
pub(super) const WEB_LAUNCHES: &[(&str, &str, Reach, &str)] = &[
    (
        "features/settings/DataSection.tsx",
        "import { revealItemInDir } from \"@tauri-apps/plugin-opener\"",
        Reach::Local,
        "설정 「데이터」가 앱 로그 폴더를 파일 관리자에서 연다 — 로컬 경로.",
    ),
    (
        "features/settings/ProjectSection.tsx",
        "import { revealItemInDir } from \"@tauri-apps/plugin-opener\"",
        Reach::Local,
        "설정 「이 프로젝트」가 `.oculpm` 폴더를 파일 관리자에서 연다 — 로컬 경로.",
    ),
    (
        "features/oculpm/watcherToast.ts",
        "import { revealItemInDir } from \"@tauri-apps/plugin-opener\"",
        Reach::Local,
        "실시간 갱신이 꺼진 원인 토스트가 사람이 누를 때 그 폴더(권한 · 없는 폴더)를 파일 관리자에서 연다 — 로컬 경로.",
    ),
];
