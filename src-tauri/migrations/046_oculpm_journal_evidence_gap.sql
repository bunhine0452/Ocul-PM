-- 증거 등급 1 의 이유 — 일지 캐시에 `evidence_gap` (0 이유 없음 · 1 명령 없음 · 2 안 봤다고 적음).
--
-- 왜: 등급 1 이 「검증 칸에 돌린 명령이 없다」 와 「명령은 있는데 스스로 안 봤다고 적었다」(11-23 에
-- 엄격해진 잣대)를 한 칩 「명령 없음」 으로 말했다. 칩 바로 아래에 `Tests 25 passed` 가 서는 일지가
-- 생겼다 (12-12 화면 진단, 플랜 `dev-bench-20261212` {#no-command-wording}).
--
-- `evidence` 와 같은 **손실 가능한 파생 칸** — SSOT 는 디스크 본문이고 `oculpm/evidence.rs` 의
-- `evidence_gap` 이 다시 계산한다. COERCION_VERSION 6 이 옛 행을 한 번 다시 투영한다.
ALTER TABLE oculpm_journal ADD COLUMN evidence_gap INTEGER NOT NULL DEFAULT 0;
