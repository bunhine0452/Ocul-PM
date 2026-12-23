//! `.oculpm/` filesystem subsystem.
//!
//! See `docs/major_update/oculpm/` for the SSOT — especially `00-spec.md`
//! and the phase guides in `phases/`.
//!
//! This module is the file-based replacement for the legacy SQLite changelog
//! pipeline. The on-disk layout, frontmatter schema, and locking protocol are
//! all specified in `00-spec.md` and must not be changed without bumping the
//! `schema_version`.

pub mod agent_cli;
pub mod agent_link; // Claude 흔적 · 훅 신호 시각 — 시작 창 · 설정 진단 (11-23)
pub mod agents;
pub mod atomic_io;
pub mod cache;
pub mod cas;
pub mod catch_up; // 새 앱의 변경이 안 간 프로젝트를 한 번에 맞춘다 (12-23)
pub mod check_infer;
pub mod claude_blocked;
pub mod claude_hooks;
pub mod claude_installs; // PATH 의 claude 설치본과 판 — 터미널의 「두 곳에 깔려 있고 판이 달라요」 (12-22)
pub mod claude_waiting;
pub mod config;
pub mod content_lang;
pub mod entry_diffs;
pub mod error;
pub mod evidence;
pub mod file_guard;
pub mod frontmatter;
pub mod index;
pub mod journal_search;
pub mod lock;
pub mod manager;
pub mod markdown;
pub mod mcp;
pub mod model_names;
/// 겹침 경고 — 살아 있는 옆 대화가 고친 파일을 고치기 직전에 짚는다 (PreToolUse 훅).
pub mod overlap;
pub mod paths;
pub mod planner;
pub mod readme;
pub mod recall; // 고치기 직전에 건네는 기억 — 그 파일에 관해 앞서 정한 것 · 안 된 것 (12-22)
pub mod receipts; // 자동 영수증 — Claude Code 의 대화 기록에서 「이 대화가 무엇을 했나」 (12-22)
pub mod redact;
pub mod refix;
pub mod related;
pub mod rules_health; // 규칙 점검 — 매 대화에 실리는 글의 크기 · 없는 경로 · 처음 보는 모델 (12-22)
pub mod session;
pub mod session_id;
pub mod shim;
pub mod spec;
pub mod supersede; // 뒤집힌 결정 표시 — related 의 supersedes ↔ superseded_by (12-16)
pub mod supervisor;
pub mod tags;
pub mod verdict;
pub mod watcher;
pub mod watcher_queue;
pub mod watcher_tasks;

#[allow(unused_imports)] // Re-exported for sibling modules landing in W1-PR3..PR8.
pub use error::{OculpmError, OculpmResult};
