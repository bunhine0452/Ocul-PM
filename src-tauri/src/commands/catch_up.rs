//! 추적하는 모든 프로젝트를 이 앱의 판에 맞추는 단추 (`oculpm::catch_up`, 사용자 요청 2026-12-23).
//!
//! 앱이 스스로 고치는 것은 제 파일뿐이다 — 규칙(`.oculpm/agents/` · AGENTS.md 의 관리 블록)과 제가 흘린 임시 파일.
//! 플러그인은 Claude Code 의 것이라 **세기만** 하고, 올리는 명령은 웹뷰가 사람이 누른 그때 터미널에서 돌린다
//! (`src/lib/catchUp.ts`). 사람이 쓴 CLAUDE.md 는 보지도 고치지도 않는다.

use std::path::PathBuf;
use std::time::SystemTime;

use tauri::State;

use super::claude_plugin::{bundled_plugin_version, plugin_lags, PluginLag};
use crate::app_error::AppError;
use crate::db::Db;
use crate::oculpm::catch_up::{rules_lag, sweep_strays, RulesLag};
use crate::oculpm::manager::OculpmManager;

/// 이 앱의 판보다 뒤처진 프로젝트 하나 — 규칙이든 플러그인이든 하나는 있다.
#[derive(Debug, Clone, serde::Serialize, specta::Type)]
pub struct ProjectLag {
    pub project_id: u32,
    pub name: String,
    pub rules: Option<RulesLag>,
    pub plugin: Option<PluginLag>,
}

/// 맞춘 결과 하나.
#[derive(Debug, Clone, serde::Serialize, specta::Type)]
pub struct CaughtUp {
    pub project_id: u32,
    pub name: String,
    /// 규칙을 새 판으로 올렸다.
    pub rules: bool,
    /// 걷은 임시 파일 수.
    pub swept: u32,
    /// 못 맞춘 까닭.
    pub error: Option<String>,
}

/// 추적 중이고 폴더가 있는 프로젝트 — 목록 순서 그대로.
async fn tracked(db: &Db) -> Result<Vec<(u32, String, PathBuf)>, AppError> {
    let projects = db.list_projects().await.map_err(|e| e.to_string())?;
    Ok(projects
        .into_iter()
        .map(|p| (p.id, p.name, PathBuf::from(p.root_path)))
        .filter(|(_, _, root)| root.join(".oculpm").join("config.toml").is_file())
        .collect())
}

/// 이 앱의 판보다 뒤처진 프로젝트들 (**읽기만** · 네트워크 0).
#[tauri::command]
#[specta::specta]
pub async fn projects_behind(db: State<'_, Db>) -> Result<Vec<ProjectLag>, AppError> {
    let projects = tracked(&db).await?;
    super::blocking(move || {
        let roots: Vec<PathBuf> = projects.iter().map(|(_, _, r)| r.clone()).collect();
        let home = crate::oculpm::paths::claude_code_home();
        let plugins = plugin_lags(home.as_deref(), &roots, &bundled_plugin_version());
        Ok(projects
            .into_iter()
            .zip(plugins)
            .map(|((project_id, name, root), plugin)| ProjectLag {
                project_id,
                name,
                rules: rules_lag(&root),
                plugin,
            })
            .filter(|l| l.rules.is_some() || l.plugin.is_some())
            .collect())
    })
    .await
    .map_err(AppError::from)
}

/// 뒤처진 규칙을 모두 올리고 흘린 임시 파일을 걷는다. 사람이 고친 규칙은 두고, 한 곳이 실패해도 나머지는 마저 한다.
#[tauri::command]
#[specta::specta]
pub async fn projects_catch_up(
    db: State<'_, Db>,
    manager: State<'_, OculpmManager>,
) -> Result<Vec<CaughtUp>, AppError> {
    catch_up(&db, &manager).await
}

async fn catch_up(db: &Db, manager: &OculpmManager) -> Result<Vec<CaughtUp>, AppError> {
    let mut out = Vec::new();
    for (project_id, name, root) in tracked(db).await? {
        let probe = root.clone();
        let (due, swept) = super::blocking(move || {
            Ok((
                rules_lag(&probe).is_some_and(|l| !l.edited),
                sweep_strays(&probe, SystemTime::now()),
            ))
        })
        .await?;
        let error = if due {
            match manager.apply_master_upgrade(db, project_id).await {
                Ok(report) => report.results.into_iter().find_map(|r| r.error),
                Err(e) => Some(e.to_string()),
            }
        } else {
            None
        };
        if due || swept > 0 {
            tracing::info!(target: "oculpm::catch_up", project_id, due, swept, error = ?error, "프로젝트를 새 판에 맞췄다");
            out.push(CaughtUp {
                project_id,
                name,
                rules: due && error.is_none(),
                swept,
                error,
            });
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::oculpm::agents::{embedded_template_version, master_path, template_version};

    const V20: &str = include_str!("../oculpm/agents/fixtures/master_ko_v20.md");

    /// 한 번에 — 옛 원본은 AGENTS.md 까지 새 판이 되고, 고친 규칙과 추적하지 않는 폴더는 한 글자도 안 바뀐다. 한 곳이
    /// 막혀도(감시에 등록되지 않음) 나머지는 마저 간다.
    #[tokio::test]
    async fn one_call_brings_every_original_up_and_leaves_the_rest() {
        let tmp = tempfile::TempDir::new().unwrap();
        let db = Db::open(tmp.path().join("t.db")).await.unwrap();
        let manager = OculpmManager::new();
        let edited = format!("{V20}\n- 우리 팀은 스쿼시만 쓴다\n");
        let mut roots = std::collections::HashMap::new();
        for (name, master, known) in [
            ("stuck", V20, false),
            ("old", V20, true),
            ("edited", edited.as_str(), true),
            ("fresh", crate::oculpm::agents::MASTER_KO, true),
        ] {
            let root = tmp.path().join(name);
            std::fs::create_dir_all(&root).unwrap();
            let id = db
                .create_project(name.into(), root.to_string_lossy().into())
                .await
                .unwrap();
            let setup = OculpmManager::new();
            let m = if known { &manager } else { &setup };
            m.init_project(id, &root, "ko").await.unwrap();
            m.sync_agents(&db, id).await.unwrap();
            std::fs::write(master_path(&root), master).unwrap();
            roots.insert(name, root);
        }
        let bare = tmp.path().join("bare");
        std::fs::create_dir_all(&bare).unwrap();
        db.create_project("bare".into(), bare.to_string_lossy().into())
            .await
            .unwrap();
        let read = |name: &str| std::fs::read_to_string(master_path(&roots[name])).unwrap();

        let mut got = catch_up(&db, &manager).await.unwrap();
        got.sort_by(|a, b| a.name.cmp(&b.name));
        let seen: Vec<_> = got
            .iter()
            .map(|c| (c.name.as_str(), c.rules, c.error.is_some()))
            .collect();
        assert_eq!(seen, [("old", true, false), ("stuck", false, true)]);

        assert_eq!(template_version(&read("old")), embedded_template_version());
        let agents_md = std::fs::read_to_string(roots["old"].join("AGENTS.md")).unwrap();
        assert!(
            agents_md.contains(&format!(
                "template_version: {}",
                embedded_template_version()
            )),
            "에이전트가 읽는 파일까지 새 판이어야 한다"
        );
        assert_eq!(read("edited"), edited);
        assert!(!bare.join(".oculpm").exists());

        // 다시 눌러도 할 일이 없다 — 막힌 곳만 다시 말한다.
        let again = catch_up(&db, &manager).await.unwrap();
        assert_eq!(again.len(), 1);
        assert_eq!(again[0].name, "stuck");
    }
}
