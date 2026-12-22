//! 자동 영수증 (`oculpm::receipts`)과 규칙 점검 (`oculpm::rules_health`) — 앱이 스스로 읽는 것.

use tauri::State;

use crate::db::Db;
use crate::oculpm::receipts::{self, ConversationReceipts};
use crate::oculpm::rules_health::{self, RulesHealth};

async fn project_root(db: &Db, project_id: u32) -> Result<std::path::PathBuf, String> {
    let project = db
        .get_project(project_id)
        .await
        .map_err(|e| e.to_string())?;
    Ok(std::path::PathBuf::from(project.root_path))
}

/// 최근 `days` 일에 끝난 대화의 영수증, 새것이 위. 이 프로젝트의 Claude Code 대화 기록(`~/.claude/projects/`)에서
/// 바뀐 것만 읽어 원장에 옮긴 뒤 낸다. 프롬프트 · 응답 · 명령의 출력은 옮기지 않는다. 네트워크 0.
#[tauri::command]
#[specta::specta]
pub async fn conversation_receipts(
    db: State<'_, Db>,
    project_id: u32,
    days: u32,
) -> Result<ConversationReceipts, String> {
    let root = project_root(&db, project_id).await?;
    super::blocking(move || {
        let home = crate::oculpm::paths::claude_code_home();
        let now = crate::clock::now().as_second();
        Ok(receipts::recent(&root, home.as_deref(), days, now))
    })
    .await
}

/// 매 대화에 실리는 규칙의 상태 — 크기 · 지금 없는 경로 · 다시 볼 까닭. `model` 은 가장 최근 대화의 모델
/// ([`ConversationReceipts::latest_model`]). 규칙 파일은 읽기만 한다.
#[tauri::command]
#[specta::specta]
pub async fn rules_health(
    db: State<'_, Db>,
    project_id: u32,
    model: Option<String>,
) -> Result<RulesHealth, String> {
    let root = project_root(&db, project_id).await?;
    super::blocking(move || Ok(rules_health::check(&root, model))).await
}

/// 「이대로 둘게요」 — 지금 규칙을 기준으로 적어 같은 까닭으로 다시 말하지 않는다.
#[tauri::command]
#[specta::specta]
pub async fn rules_reviewed(
    db: State<'_, Db>,
    project_id: u32,
    model: Option<String>,
) -> Result<(), String> {
    let root = project_root(&db, project_id).await?;
    super::blocking(move || {
        rules_health::reviewed(&root, model);
        Ok(())
    })
    .await
}
