//! 프로젝트 지도 (계획 `project-map-20261222`) — 파일과 다녀간 작업(`project_map`), 지도가 되는 실제 동네(`region`).

use std::path::PathBuf;

use tauri::{Manager, State};

use crate::app_error::AppError;
use crate::db::Db;
use crate::oculpm::cache::JournalCache;
use crate::project_map::{self, EntryFiles, FileStory, ProjectMap};
use crate::region::{self, PlaceHit, Region};

fn data_dir(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    app.path()
        .app_data_dir()
        .map_err(|e| AppError::new("map_failed", e.to_string()))
}

async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, AppError> + Send + 'static,
) -> Result<T, AppError> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| AppError::new("map_failed", e.to_string()))?
}

/// 지도에 놓을 파일과 최근 30일의 바뀐 횟수. 파일은 이름과 크기만 본다 — 내용은 읽지 않는다.
#[tauri::command]
#[specta::specta]
pub async fn project_map(db: State<'_, Db>, project_id: u32) -> Result<ProjectMap, AppError> {
    let root = db.project_root(project_id).await?;
    blocking(move || Ok(project_map::read(&root))).await
}

/// 그날의 일지마다 적힌 파일 — 지나간 길을 지도에 그린다.
#[tauri::command]
#[specta::specta]
pub async fn map_day(
    db: State<'_, Db>,
    project_id: u32,
    workday: String,
) -> Result<Vec<EntryFiles>, AppError> {
    let rows = JournalCache::new(&db)
        .range_entries(project_id, &workday, &workday)
        .await?;
    Ok(rows
        .into_iter()
        .map(|e| EntryFiles {
            entry: e.relative_path,
            files: e.files,
        })
        .collect())
}

/// 파일 하나에 다녀간 작업과 커밋.
#[tauri::command]
#[specta::specta]
pub async fn map_file(
    db: State<'_, Db>,
    project_id: u32,
    path: String,
) -> Result<FileStory, AppError> {
    let root = db.project_root(project_id).await?;
    let (visits, visits_total) = JournalCache::new(&db)
        .entries_touching(project_id, &path, 8)
        .await?;
    let commits = blocking(move || Ok(project_map::commits_of(&root, &path))).await?;
    Ok(FileStory {
        visits,
        visits_total,
        commits,
    })
}

/// 이 프로젝트가 서 있는 동네 — 프로젝트가 없으면(시작 창의 바탕) 앱에 든 동네. 네트워크를 만지지 않는다.
#[tauri::command]
#[specta::specta]
pub async fn map_region(
    app: tauri::AppHandle,
    project_id: Option<u32>,
) -> Result<Region, AppError> {
    let dir = data_dir(&app)?;
    blocking(move || match project_id {
        Some(id) => region::load(&dir, id),
        None => region::built_in(),
    })
    .await
}

/// 동네 이름으로 찾기 — 사용자가 「찾기」 를 누를 때만. 친 글자만 나간다.
#[tauri::command]
#[specta::specta]
pub async fn map_region_find(query: String, lang: String) -> Result<Vec<PlaceHit>, AppError> {
    region::find(&query, &lang).await
}

/// 고른 동네의 지도를 한 번 받아 담는다 — 사용자가 고를 때만. `seats` 는 파일이 들어갈 건물 수.
#[tauri::command]
#[specta::specta]
pub async fn map_region_pick(
    app: tauri::AppHandle,
    project_id: u32,
    place: PlaceHit,
    seats: u32,
) -> Result<Region, AppError> {
    let region = region::draw(&place, seats).await?;
    let dir = data_dir(&app)?;
    blocking(move || {
        region::save(&dir, project_id, &region)?;
        Ok(region)
    })
    .await
}
