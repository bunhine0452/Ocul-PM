---
oculpm_plan_log: v1
plan: tech-backlog-20261028
---

<!-- oculpm:plan-log begin v1 -->
| 시각 | 항목 | 에이전트 | 변화 | 일지 | 메모 |
|---|---|---|---|---|---|
| 2026-11-01T15:49:35+09:00 | #dead-tables | claude-code | ☐→x | .oculpm/journal/20261101/Refactors/1549_refactor_optimize-dead-code-sweep.md | 판정 ✓ cargo test 1065 passed · 0 failed — migration 044 가 독자 없는 표 18개 DROP(graph·symbol 은 043). mobile_devices 는 CLAUDE.md 대로 남김 |
| 2026-11-01T15:49:44+09:00 | #history-purge | claude-code | ☐→! | .oculpm/journal/20261101/Refactors/1549_refactor_optimize-dead-code-sweep.md | 쓰는 쪽(history.rs)을 걷어 더는 안 쌓인다. 남은 .oculpm/index/history/ (이 저장소 328MB) 를 앱이 지울지는 사용자 결정 |
| 2026-11-01T15:49:50+09:00 | #fastembed7 | claude-code | ☐→- |  | 근거 소멸 — fastembed·ort 는 4.0 에서 의존성째 걷었다 |
| 2026-11-01T16:17:33+09:00 | #history-purge | claude-code | !→x | .oculpm/journal/20261101/Chores/1617_chore_purge-local-history-folders.md | 판정 ✓ 추적 프로젝트 12곳 .oculpm/index/history 삭제 (약 1.5GB), 쓰는 코드는 a7b576da 에서 걷음 |
| 2026-11-12T03:28:00+09:00 | #ime-double-windows | claude-code | ☐→~ | .oculpm/journal/20261112/Bugs/0326_bug_ime-double-after-alt-v.md | 판정 ✓ pnpm test Tests 1098 passed (1098). 조건은 부하가 아니라 Alt+V(사용자 11-12) — 한글 keypress 를 xterm 에 넘기지 않는다. 설치본 확인 전이라 ~ |
| 2026-11-15T11:33:35+09:00 | #linux-ctrl-shift-v | claude-code | →☐ |  | ← quality-round-20261115 이월 |
| 2026-11-15T11:33:35+09:00 | #ps51-and-and | claude-code | →☐ |  | ← quality-round-20261115 이월 |
| 2026-11-15T11:33:35+09:00 | #palette-cross-window-focus | claude-code | →☐ |  | ← quality-round-20261115 이월 |
| 2026-11-15T11:33:35+09:00 | #today-crashed-claude | claude-code | →☐ |  | ← quality-round-20261115 이월 |
| 2026-11-15T11:33:35+09:00 | #status-band-overlay | claude-code | →☐ |  | ← quality-round-20261115 이월 |
| 2026-11-15T11:33:35+09:00 | #tab-close-target | claude-code | →☐ |  | ← quality-round-20261115 이월 |
| 2026-11-15T11:33:35+09:00 | #shift-enter-ctrl-g | claude-code | →☐ |  | ← quality-round-20261115 이월 |
| 2026-11-15T11:33:35+09:00 | #p2-terminal-next | claude-code | →☐ |  | ← quality-round-20261115 이월 |
| 2026-11-15T11:33:35+09:00 | #p2-terminal-agents | claude-code | →☐ |  | ← quality-round-20261115 이월 |
| 2026-11-15T11:33:35+09:00 | #p2-terminal-input | claude-code | →☐ |  | ← quality-round-20261115 이월 |
| 2026-11-15T11:33:35+09:00 | #p2-windows-deep | claude-code | →☐ |  | ← quality-round-20261115 이월 |
| 2026-11-15T11:33:35+09:00 | #p2-flow | claude-code | →☐ |  | ← quality-round-20261115 이월 |
| 2026-11-23T21:29:11+09:00 | #love-fix-dup | claude-code | →☐ | .oculpm/journal/20261123/Chores/2126_chore_love-round-merge-final-review.md | ← love-round-20261123 최종 검수 이월 |
| 2026-11-23T21:29:11+09:00 | #love-receipt-nonrepo | claude-code | →☐ | .oculpm/journal/20261123/Chores/2126_chore_love-round-merge-final-review.md | ← love-round-20261123 최종 검수 이월 |
| 2026-11-23T21:29:11+09:00 | #love-archive-order | claude-code | →☐ | .oculpm/journal/20261123/Chores/2126_chore_love-round-merge-final-review.md | ← love-round-20261123 최종 검수 이월 |
| 2026-11-23T21:29:11+09:00 | #love-include-toctou | claude-code | →☐ | .oculpm/journal/20261123/Chores/2126_chore_love-round-merge-final-review.md | ← love-round-20261123 최종 검수 이월 |
| 2026-11-23T21:29:11+09:00 | #love-hook-tail | claude-code | →☐ | .oculpm/journal/20261123/Chores/2126_chore_love-round-merge-final-review.md | ← love-round-20261123 최종 검수 이월 |
| 2026-11-23T21:29:11+09:00 | #love-shots | claude-code | →☐ | .oculpm/journal/20261123/Chores/2126_chore_love-round-merge-final-review.md | ← love-round-20261123 최종 검수 이월 |
| 2026-11-23T21:29:11+09:00 | #love-ext-release | claude-code | →☐ | .oculpm/journal/20261123/Chores/2126_chore_love-round-merge-final-review.md | ← love-round-20261123 최종 검수 이월 |
| 2026-11-23T21:29:11+09:00 | #love-plugin-readme | claude-code | →☐ | .oculpm/journal/20261123/Chores/2126_chore_love-round-merge-final-review.md | ← love-round-20261123 최종 검수 이월 |
<!-- oculpm:plan-log end -->
