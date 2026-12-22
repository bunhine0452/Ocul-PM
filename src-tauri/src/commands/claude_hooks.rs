//! PR-CI0 — Claude Code 훅 연동 커맨드 (docs/claude-integration/00-master-plan.md D2).
//!
//! Today·시작 창이 읽는 훅 신호 커맨드. 실제 로직은
//! `oculpm::claude_hooks` 소유 — 여기는 project_id → 루트 해석과 에러 문자열
//! 변환만 한다 (commands 는 얇게, CLAUDE.md 규약).

use tauri::State;

use crate::db::Db;
use crate::oculpm::claude_blocked as blocked;
use crate::oculpm::claude_hooks::{self, JournalMissingSignal};
use crate::oculpm::claude_waiting as waiting;

async fn project_root(db: &Db, project_id: u32) -> Result<std::path::PathBuf, String> {
    let project = db
        .get_project(project_id)
        .await
        .map_err(|e| e.to_string())?;
    Ok(std::path::PathBuf::from(project.root_path))
}

/// H3b — 플러그인 SessionEnd 훅이 남긴 "일지 없이 끝난 세션" 신호를 최근
/// `days`일 범위로 반환한다 (읽기 전용, 최신 우선). 신호 파일이 없으면 빈
/// 배열 — 플러그인 미설치 프로젝트에서 에러 경로를 만들지 않는다.
#[tauri::command]
#[specta::specta]
pub async fn journal_missing_signals(
    db: State<'_, Db>,
    project_id: u32,
    days: u32,
) -> Result<Vec<JournalMissingSignal>, String> {
    let root = project_root(&db, project_id).await?;
    Ok(claude_hooks::journal_missing_signals(&root, days))
}

/// 검증 칸에 적힌 명령을 그 대화의 실행 기록에서 못 찾은 일지 — Stop 훅의 증거 대조가 짚은 것 가운데
/// 아직 고쳐지지 않은 것 (`verdict::claims`, 읽기 전용 · 새것이 위). 원장이 없으면 빈 배열.
#[tauri::command]
#[specta::specta]
pub async fn claims_unseen(
    db: State<'_, Db>,
    project_id: u32,
    days: u32,
) -> Result<Vec<crate::oculpm::verdict::claims::UnseenClaimSignal>, String> {
    let root = project_root(&db, project_id).await?;
    super::blocking(move || Ok(crate::oculpm::verdict::claims::unseen_signals(&root, days))).await
}

/// 대화가 한 큰 행동(밀어 올림 · 지움 · 배포 · 머지 …)을 그 대화의 일지 어디에도 적지 않은 일지 — Stop 훅이 짚은 것
/// 가운데 아직 고쳐지지 않은 것 (`verdict::actions`, 읽기 전용 · 새것이 위). 원장이 없으면 빈 배열.
#[tauri::command]
#[specta::specta]
pub async fn actions_unreported(
    db: State<'_, Db>,
    project_id: u32,
    days: u32,
) -> Result<Vec<crate::oculpm::verdict::actions::UnreportedActionSignal>, String> {
    let root = project_root(&db, project_id).await?;
    super::blocking(move || {
        Ok(crate::oculpm::verdict::actions::unreported_signals(
            &root, days,
        ))
    })
    .await
}

/// 일지 하나의 빨강 → 초록 — 같은 확인 명령이 그 대화 안에서 실패한 뒤 통과했으면 그 명령과 두 시각
/// (`verdict::red_green`, 명령 원장만 읽는다). 처음부터 통과했거나 원장이 없으면 `null`. 판정 줄과는 무관하다.
#[tauri::command]
#[specta::specta]
pub async fn journal_red_green(
    db: State<'_, Db>,
    project_id: u32,
    relative_path: String,
) -> Result<Option<crate::oculpm::verdict::red_green::RedGreen>, String> {
    let root = project_root(&db, project_id).await?;
    super::blocking(move || {
        Ok(crate::oculpm::verdict::red_green::red_green(
            &root,
            &relative_path,
        ))
    })
    .await
}

/// 에이전트와 이어졌는가 — 이 기기의 Claude Code 흔적과 이 프로젝트의 마지막 훅 신호 시각 (11-23).
/// 시작 창은 프로젝트 없이(`None`), 설정의 「일지가 안 와요」 진단은 프로젝트와 함께 묻는다. 파일만 본다.
#[tauri::command]
#[specta::specta]
pub async fn agent_link_health(
    db: State<'_, Db>,
    project_id: Option<u32>,
) -> Result<crate::oculpm::agent_link::AgentLinkHealth, String> {
    let root = match project_id {
        Some(id) => Some(project_root(&db, id).await?),
        None => None,
    };
    super::blocking(move || Ok(crate::oculpm::agent_link::health(root.as_deref()))).await
}

/// 셸의 PATH(터미널이 claude 를 띄우기 전에 셸이 찍어 준 글)에 claude 가 몇 벌이고 각각 무슨 판인가 (12-22).
/// 파일만 본다 — 자식 프로세스도 네트워크도 없다. 첫 것이 셸이 띄우는 것이다.
#[tauri::command]
#[specta::specta]
pub async fn claude_installs(
    path: String,
) -> Result<Vec<crate::oculpm::claude_installs::ClaudeInstall>, String> {
    super::blocking(move || {
        let home = crate::oculpm::paths::home_dir();
        Ok(crate::oculpm::claude_installs::installs_in(
            &path,
            home.as_deref(),
        ))
    })
    .await
}

/// 이 프로젝트에서 Claude 가 사람을 기다리는 세션들 (플러그인 Notification 훅, #notify-hook).
/// [`waiting::WAITING_STALE_MINUTES`] 보다 오래된 것은 지우고 돌려준다.
#[tauri::command]
#[specta::specta]
pub fn claude_waiting(
    state: State<'_, waiting::ClaudeWaitingState>,
    project_id: u32,
) -> Vec<waiting::ClaudeWaiting> {
    let cutoff = crate::clock::now()
        - crate::clock::SignedDuration::from_mins(waiting::WAITING_STALE_MINUTES);
    let Ok(mut all) = state.0.lock() else {
        return Vec::new();
    };
    let Some(table) = all.get_mut(&project_id) else {
        return Vec::new();
    };
    table.retain(|_, w| {
        crate::clock::parse_rfc3339(&w.since)
            .map(|t| t >= cutoff)
            .unwrap_or(true)
    });
    let mut out: Vec<_> = table.values().cloned().collect();
    out.sort_by(|a, b| b.since.cmp(&a.since));
    out
}

/// 「알았어요」 — 그 기다림을 지운다(바깥 터미널이라 앱 안에서 갈 곳이 없다). 모든 창이 다시 읽는다.
#[tauri::command]
#[specta::specta]
pub fn claude_waiting_dismiss(
    app: tauri::AppHandle,
    state: State<'_, waiting::ClaudeWaitingState>,
    project_id: u32,
    session_id: String,
) {
    let removed = state
        .0
        .lock()
        .ok()
        .and_then(|mut all| {
            all.get_mut(&project_id)
                .map(|t| t.remove(&session_id).is_some())
        })
        .unwrap_or(false);
    if removed {
        use tauri_specta::Event;
        let _ = waiting::ClaudeWaitingChanged { project_id }.emit(&app);
    }
}

/// 이 프로젝트에서 자동 모드가 막은 행동들 (플러그인 PermissionDenied 훅, 11-22 #auto-blocked) —
/// 최근 것부터. [`blocked::BLOCKED_STALE_HOURS`] 보다 오래된 것은 지우고 돌려준다.
#[tauri::command]
#[specta::specta]
pub fn claude_blocked(
    state: State<'_, blocked::ClaudeBlockedState>,
    project_id: u32,
) -> Vec<blocked::ClaudeBlocked> {
    let Ok(mut all) = state.0.lock() else {
        return Vec::new();
    };
    let Some(list) = all.get_mut(&project_id) else {
        return Vec::new();
    };
    blocked::drop_stale(list, crate::clock::now());
    let mut out = list.clone();
    out.sort_by(|a, b| b.at.cmp(&a.at));
    out
}

/// 「알았어요」 — 이 프로젝트의 막힌 행동을 전부 지운다(한 줄에 「N건」 으로 서므로 함께). 모든 창이 다시 읽는다.
#[tauri::command]
#[specta::specta]
pub fn claude_blocked_dismiss(
    app: tauri::AppHandle,
    state: State<'_, blocked::ClaudeBlockedState>,
    project_id: u32,
) {
    let removed = state
        .0
        .lock()
        .ok()
        .and_then(|mut all| all.remove(&project_id))
        .is_some_and(|list| !list.is_empty());
    if removed {
        use tauri_specta::Event;
        let _ = blocked::ClaudeBlockedChanged { project_id }.emit(&app);
    }
}

/// 앱에 떠 있는 Claude 의 질문들 (MCP `ask_user`, #ask-user) — 오래된 것부터.
#[tauri::command]
#[specta::specta]
pub async fn claude_questions(
    db: State<'_, Db>,
    project_id: u32,
) -> Result<Vec<waiting::ClaudeQuestion>, String> {
    let root = project_root(&db, project_id).await?;
    Ok(waiting::pending_questions(&root))
}

/// 사람이 앱에서 답했다 — 기다리던 `ask_user` 가 그 답을 Claude 에게 돌려준다. 모든 창이 다시 읽는다.
#[tauri::command]
#[specta::specta]
pub async fn claude_question_answer(
    app: tauri::AppHandle,
    db: State<'_, Db>,
    project_id: u32,
    id: String,
    answer: String,
) -> Result<(), String> {
    let root = project_root(&db, project_id).await?;
    waiting::write_answer(&root, &id, &answer)?;
    use tauri_specta::Event;
    let _ = waiting::ClaudeQuestionsChanged { project_id }.emit(&app);
    Ok(())
}
