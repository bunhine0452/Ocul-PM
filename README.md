<div align="center">

<img src="landing/banner.png" alt="Ocul: 「다 됐습니다」 대신, 영수증을 받으세요. 오른쪽에 서울 성수동 지도 위에 선 프로젝트." width="100%" />

<img src="landing/demo.gif" alt="Ocul 데모: 지도 위의 「오늘」 판에서 Claude 의 질문에 답하면 터미널의 Claude 가 그 답을 받아 일지와 확인 결과를 남기고, 작업 일지 · 변경 · 계획이 이어진다" width="100%" />

<sub>실제 화면입니다. 이 저장소의 일지로 채웠고, Claude 의 질문 한 줄만 데모입니다. 여러분의 터미널에서 돌려도 같은 기록이 남습니다.</sub>

<h3>「다 됐습니다」 대신, 영수증을 받으세요.</h3>

<p>Claude Code · Codex 가 「다 됐다」고 한 일을 3분 안에 믿거나 반박하게 해 주는 로컬 도구입니다. 코딩 에이전트가 일을 끝낼 때마다 <b>무엇을 바꿨고 어떤 명령으로 확인했는지</b>가 프로젝트 폴더에 마크다운으로 남습니다. Ocul 은 그중 <b>확인 안 된 것만</b> 당신 앞에 세웁니다 — 실패한 확인 명령, 명령 증거 없는 일지, 어느 일지에도 없는 변경.<br/>
Claude Code 를 쓴다면 데스크톱 앱에서 기록을 켜고 플러그인 두 줄을 더하면 됩니다. Codex · Cursor · Gemini CLI 도 규칙 파일 한 장으로 기록합니다. 서버도 계정도 없고, 앱은 LLM 을 부르지 않습니다.</p>

[![CI](https://github.com/bunhine0452/Ocul-PM/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/bunhine0452/Ocul-PM/actions/workflows/ci.yml)
[![Latest release](https://badgen.net/github/tag/bunhine0452/Ocul-PM?icon=github&label=download&color=12a06b)](https://github.com/bunhine0452/Ocul-PM/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/bunhine0452/Ocul-PM/total?color=12a06b&label=downloads&cacheSeconds=3600)](https://github.com/bunhine0452/Ocul-PM/releases)
[![Platform](https://img.shields.io/badge/macOS-Apple%20Silicon-111?logo=apple)](https://github.com/bunhine0452/Ocul-PM/releases/latest)
[![Windows beta](https://img.shields.io/badge/Windows-x64%20%EB%B2%A0%ED%83%80-111?logo=windows)](https://github.com/bunhine0452/Ocul-PM/releases/latest)
[![Linux beta](https://img.shields.io/badge/Linux-x64%20%EB%B2%A0%ED%83%80-111?logo=linux&logoColor=white)](https://github.com/bunhine0452/Ocul-PM/releases/latest)
[![Built with Tauri 2](https://img.shields.io/badge/Tauri-2-24C8A0?logo=tauri&logoColor=white)](https://tauri.app)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-%ED%9B%84%EC%9B%90%ED%95%98%EA%B8%B0-FF5E5B?logo=kofi&logoColor=white)](https://ko-fi.com/beachcombers)

<a href="https://www.producthunt.com/products/ocul-pm?embed=true&amp;utm_source=badge-featured&amp;utm_medium=badge&amp;utm_campaign=badge-ocul-pm" target="_blank"><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1237239&amp;theme=dark"><img src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1237239&amp;theme=light" alt="Ocul — Product Hunt 에서 보기" width="250" height="54" /></picture></a>

[oculpm.com](https://oculpm.com) · [위키](https://oculpm.com/wiki) · [다운로드](https://github.com/bunhine0452/Ocul-PM/releases/latest) · [변경 이력](CHANGELOG.md) · [이슈](https://github.com/bunhine0452/Ocul-PM/issues)

한국어 · [English](README.en.md)

</div>

---

에이전트는 일을 끝내면 「다 됐습니다」라고 말합니다. 테스트가 정말 통과했는지, 어떤 파일을 왜 바꿨는지, 빠뜨린 것은 없는지는 그 말 안에 없습니다. 확인하려면 diff 와 로그를 처음부터 다시 읽어야 하고, 다음 날 새 대화에는 그 맥락마저 없습니다.

시작은 세 걸음입니다. ① [앱을 내려받아](https://github.com/bunhine0452/Ocul-PM/releases/latest) 프로젝트 폴더를 열고 기록을 켭니다(macOS, Windows · Linux 베타) — `.oculpm/` 폴더와 규칙 파일이 생기고, 플러그인의 기록 도구도 앱에 들어 있습니다. ② 터미널에서 플러그인 두 줄(Claude Code 안에서는 `/plugin marketplace add …` · `/plugin install …`). ③ 열려 있던 Claude 는 다시 시작하세요.

```text
claude plugin marketplace add bunhine0452/Ocul-PM
claude plugin install oculpm@oculpm
```

필요한 것: [Claude Code](https://code.claude.com) CLI(`claude` 가 터미널에서 도는 것) · `git`(변경을 일지와 맞춰 보려면) · Windows 는 Git for Windows(Git Bash). 플러그인은 `.oculpm/` 이 있는 프로젝트에서만 움직이고, 앱 없이는 그 폴더를 만들 수 없습니다.

**일지가 안 오면** 이 순서로 보세요. 앱 설정 → 에이전트의 「고칠 것」 과 「일지가 안 와요」 행이 같은 것을 짚습니다. ① 플러그인이 이 프로젝트에 켜졌나(Claude 안에서 `/plugin`) ② 앱을 응용 프로그램 폴더 등 제자리에 두었나(플러그인이 앱의 기록 도구를 찾습니다) ③ 앱의 실시간 갱신이 꺼지지 않았나 ④ 그 프로젝트에 `.oculpm/` 이 있나(없으면 훅과 도구가 아무것도 하지 않습니다 — 앱에서 기록 켜기) ⑤ `claude` 가 PATH 에서 열리나.

Ocul 은 그 말 대신 영수증을 남깁니다. 프로젝트 폴더에 규칙 파일(`AGENTS.md`) 하나를 심으면 에이전트는 흔적에 남지 않는 것(왜 · 안 된 것 · 못 본 것)을 `.oculpm/journal/` 에 마크다운 일지로 남깁니다. 바꾼 파일 · 확인 명령과 돌아온 결과 · 커밋은 앱이 Claude Code 의 대화 기록과 git 에서 직접 읽습니다. 다음 대화는 그 일지와 남은 계획 — 완료 조건 · 확인 명령 · 마지막 확인 결과 — 을 시작 컨텍스트로 받아 이어서 합니다. 앱은 그 기록에서 **사람이 볼 것만** 펼칩니다: 확인 명령 실패, 실패한 채 끝난 대화, 명령 증거 없는 일지, 어느 일지에도 없는 변경, 막힌 항목, 사람 몫 결정. 증거가 선 일은 한 줄로 둡니다. 원본이 전부 마크다운 파일이라 코드와 함께 커밋할 수 있고, 앱이 없어도 그냥 읽힙니다.

서버는 없습니다. 데이터는 프로젝트의 `.oculpm/` 폴더와 로컬 SQLite 캐시에만 있고, **앱은 LLM 을 부르지 않으며 화면(웹뷰)은 바깥 호스트에 닿지 않습니다.** 기기를 떠나는 것은 여러분이 시작한 것뿐입니다 — 새 버전 확인, 여러분이 누른 링크(OS 브라우저가 엽니다), 그리고 지도의 동네를 찾거나 고를 때 친 이름과 그 둘레의 지도 번호(OpenStreetMap · OpenFreeMap). 설정에서 「바깥 날씨」 를 켠 사람에게만 하나가 더 있습니다 — 고른 곳의 위도 · 경도가 날씨 서버(open-meteo.com)로 나갑니다. 기본은 꺼짐입니다. 세어 볼 수 있는 전체 목록은 [oculpm.com/privacy](https://oculpm.com/privacy) 에 있고, 그 목록은 빌드가 지킵니다(`src-tauri/tests/egress_inventory.rs`).

> **약속은 열한 문장입니다** — [docs/PROMISE.md](docs/PROMISE.md). 에이전트가 아무것도 안 적어도 대화가 한 일이 남고, 몇 초 안에 화면에 서고, diff 가 붙고, 오늘 화면은 사람이 볼 것만 펼치고, 다음 대화가 완료 조건 · 확인 명령 · 마지막 확인 결과를 이어받고, 데이터는 기기를 떠나지 않습니다. 지금 앱의 탭은 셋입니다 — **지도 · 계획 · 터미널**. 「오늘 · 작업 일지 · 변경」 은 지도 위의 판 셋입니다(설정은 ⌘, 로 열고, 프로젝트가 없을 때는 시작 창이 뜹니다). 원칙은 하나, **예외만 보여 준다**: 화면의 크기는 에이전트가 한 양이 아니라 사람이 볼 것에 비례하고, 하루 3건 쓰는 사람과 60건 쓰는 사람이 모드 없이 같은 화면을 씁니다. 무엇을 걷었고 왜인지(실측)도 그 문서에 있습니다.

## 한 왕복 — 작업 · 일지와 확인 결과 · 이어하기

기능 목록보다 이 왕복 하나가 이 앱의 전부입니다. 평소 쓰는 프로젝트에서 그대로 해 보세요.

1. **작업** — 터미널의 Claude Code 에 평소처럼 시킵니다. 앱에서 폴더를 고르고 기록을 켜면 `AGENTS.md` 가 심어지고, [플러그인 두 줄](#claude-code-플러그인)이면 훅과 기록 도구까지 붙습니다.
2. **일지와 확인 결과** — 작업이 끝나면 에이전트가 일지를 남기고, 앱을 켜 두었다면 몇 초 안에 작업 일지와 오늘 화면에 뜹니다. 검증 칸에 돌린 명령과 결과 끝 줄이 없으면 그 일지는 오늘 화면 「검증 없이 끝난 일지」에 섭니다. 계획의 확인 명령을 돌린 결과는 `판정 ✓|✗ <결과 끝 줄>` 한 줄로 남아, 계획 화면 제목 바로 아래의 「마지막 확인 결과」가 됩니다.
3. **이어하기** — 다음 날 새 대화를 열면 플러그인의 SessionStart 훅이 최근 계획의 완료 조건 · 확인 명령 · 마지막 확인 결과 · 미완 항목과 마지막 일지 3건을 시작 컨텍스트에 싣습니다. 오늘 · 계획 화면의 [터미널에서 실행](오늘 화면에서는 `r`)이 앱 안 터미널의 새 세션에서 `claude` 가 다음 항목부터 잇게 하고, [끝까지 (/goal)]는 계획의 완료 조건 · 확인 명령을 Claude Code 의 `/goal` 로 넘겨 확인 명령이 통과할 때까지 이어 가게 합니다. 어제를 다시 설명하지 않습니다.

이 왕복은 **터미널의 Claude Code + oculpm 플러그인** 경로에서 릴리스마다 사람이 확인합니다. 다른 에이전트(Codex · Cursor · Gemini CLI …)는 1·2 단계가 규칙 파일만으로 동작하고(Codex 는 훅도 있습니다), 등급별 차이는 아래 [지원 에이전트](#지원-에이전트) 표에 있습니다.

## 왜 결과가 좋아지나 — 에이전트 운용 다섯 원칙의 자리

코딩 에이전트를 잘 쓰는 법은 이미 합의에 가깝습니다. [Anthropic 의 Claude Code 안내서](https://code.claude.com/docs/en/best-practices), [Simon Willison 의 에이전트 공학 패턴](https://simonwillison.net/2026/Feb/23/agentic-engineering-patterns/), [Sonar 2026 개발자 조사](https://www.sonarsource.com/company/press-releases/sonar-data-reveals-critical-verification-gap-in-ai-coding/), [METR 의 생산성 실측](https://metr.org/blog/2026-02-24-uplift-update/)이 같은 다섯 줄을 말합니다. 문제는 그 다섯이 `/clear` 한 번에 사라진다는 것이고, Ocul 은 그 다섯 질문이 세션 경계를 넘어 남는 자리입니다 ([Rieseberg 의 고도 · 깊이 · 범위](https://felixrieseberg.com/how-to-be-more-ambitious-a-tutorial-for-humans-with-models/) 그대로).

| 원칙 | 출처 | Ocul 의 자리 |
|---|---|---|
| ① 코드 전에 **완료 조건**을 결과로 적는다 | Anthropic "write the spec first" | 플랜마다 `**완료 조건:**` 한 줄 — 할 일이 아니라 「무엇이 참이 되면 끝인가, 그다음 무엇이 일어나야 하나」. 시작 훅이 매 세션 항목보다 먼저 싣고, 계획 화면이 제목 바로 아래 둡니다 |
| ② 에이전트에게 **통과/실패를 내는 것**을 준다 | Anthropic "something it can run that comes back pass or fail" · Willison "first run the tests" | 플랜의 `**확인 명령:**`. 결과는 `판정 ✓|✗ <결과 끝 줄>` 로 남고 시작 훅과 계획 화면이 같은 규칙으로 「마지막 확인 결과」를 읽습니다 — 항목이 다 닫혀도 확인 명령이 통과해야 끝. `/oculpm:inception` 은 첫 항목에서 그 명령을 만들고 지금 빨강임을 보입니다 |
| ③ **주장이 아니라 명령과 출력**을 증거로 받는다 | Anthropic "'All tests pass' tells you very little" | 일지의 검증 칸. 명령 증거가 없는 일지는 오늘 화면 「검증 없이 끝난 일지」에 서고, 작업 일지 상세의 검증 상자가 「주장일 뿐이에요」 라고 짚습니다 |
| ④ 테스트가 초록이어도 **실제로 돌려 본다** | Willison "passing tests don't mean the server boots" | 앱이 대화 기록에서 읽는 것은 「통과했다」는 말이 아니라 명령이 돌려준 결과입니다. 읽지 못하면 통과로 치지 않고 「결과 모름」, 확인하지 못한 것은 일지에 「미확인」 한 줄로 남습니다 |
| ⑤ **바깥 심판**이 따로 확인한다 | Sonar: 96% 가 불신, 48% 만 늘 확인 · METR: 느낌 ≠ 실측 | 앱이 대화 기록에서 확인 명령과 돌아온 결과를 직접 읽습니다. 에이전트가 적은 말이 아니라 돌린 흔적이고, 실패한 채 끝난 대화는 오늘 화면 맨 앞에 섭니다. 바깥 심판 증거가 있는 일지 비율의 목표는 [PROMISE.md](docs/PROMISE.md) 에 숫자로(97%) 적혀 있습니다 |

주지 않는 것도 적어 둡니다. 야망 자체는 사람의 몫입니다 — Ocul 은 완료 조건을 대신 만들지 않고 통과 여부를 대신 정하지 않습니다. 묻고 짚되 막지 않습니다.

## 🚀 v4.20 — 기존 프로젝트도 버튼 한 번에 새 규칙으로 맞춰요

앱을 업데이트해도 규칙(`AGENTS.md`)과 플러그인은 프로젝트마다 옛것 그대로였습니다. 이제 뒤처진 프로젝트가 있으면 「오늘」 에 줄 하나가 서고, **「모두 맞추기」** 한 번이 규칙과 플러그인을 모두 올립니다.

- **보이는 데서 돕니다** — 규칙은 앱이 바로 바꾸고, 플러그인은 앱 안 터미널에서 `claude plugin update` 가 프로젝트마다 돕니다. 설정의 「모든 프로젝트」 줄은 어디가 무엇이 뒤처졌는지 이름으로 보입니다.
- **직접 고친 규칙은 덮지 않습니다** — 배포한 원본과 다르면 그대로 두고 그렇다고 말합니다.

## v4.19 — 프로젝트가 실제 동네의 지도 한 장이 돼요

창을 열면 실제 동네의 지도가 섭니다. 폴더는 구역, 파일 하나는 실제 건물 한 채입니다. 에이전트가 오늘 바꾼 건물이 칠해지고, 볼 것은 그 자리에 핀으로 섭니다.

- **동네는 여러분이 고릅니다** — 지도 아래의 동네 이름을 눌러 동네 · 공원 · 역 이름을 찾습니다. 프로젝트마다 따로 고르고, 고르기 전에는 앱에 든 서울 성수동이 섭니다.
- **탭은 셋** — 지도(⌘1) · 계획(⌘2) · 터미널(⌘3). 「오늘 · 작업 일지 · 변경」 은 지도 위의 판 셋입니다. 「자주 고치는 곳」 은 최근 30일을 칠하고, 건물을 누르면 다녀간 작업과 커밋이 나옵니다.
- **에이전트가 안 적어도 남습니다** — 일지 없이 끝난 Claude Code 대화도 앱이 대화 기록과 git 에서 읽어 한 줄로 세웁니다(제목 · 바꾼 파일 · 확인 명령과 돌아온 결과 · 커밋). 실패한 채 끝난 대화가 맨 앞입니다.
- **규칙은 짧게, 기억은 제때** — 규칙 파일 24판은 앱이 읽을 수 있는 것을 적으라고 하지 않습니다. 어떤 파일을 고치기 직전에 그 파일의 최근 버그 · 이유 · 안 된 것을 건넵니다.
- **나가는 것 하나** — 동네를 찾거나 고를 때만, 친 이름과 그 둘레의 지도 번호가 나갑니다. 바꾸지 않으면 아무것도 나가지 않습니다.

## 지난 릴리스 한눈에

릴리스마다의 서술은 [웹 변경 이력](https://oculpm.com/changelog) 과 [CHANGELOG](CHANGELOG.md) 에 있습니다. 아래는 주제별로 한 줄씩 묶은 것이고, 그중 많은 화면이 2026-10-28 과 4.0 에서 걷혔습니다 — 걷은 근거는 [PROMISE.md](docs/PROMISE.md).

- **claude 가 두 곳에 깔려 있으면 알리기** (4.18) — Ocul 의 터미널이 Claude 를 띄울 때 설치본이 둘 이상이고 버전이 다르면, 이 터미널이 띄우는 것과 다른 설치본의 경로 · 버전을 한 번 알립니다. 파일만 읽고 명령이나 네트워크는 쓰지 않습니다.
- **옛 기록을 지금의 사실로 읽지 않게** (4.17) — `.oculpm/.ignore` 로 코드 검색에서 지난 일지 빼기(경로를 주면 그대로 찾음), 새 일지가 `supersedes` 로 적으면 `journal_search` 가 뒤집힌 옛 일지를 뒤로 보내고 `journal_read` 가 본문보다 먼저 알림, 규칙 파일 23판 「일지와 코드가 다르면 코드가 맞다」.
- **검증이 약해진 변경을 짚고, 키보드로 다니는 새 화면** (4.15 · 4.16) — 시험 건너뛰기 · 실패 삼키기가 있으면 「약화」 한 줄, 하고서 안 적은 행동과 명령 원장, `미확인:` 줄과 커밋의 `Ocul-Journal:` 줄, ⌘E 다음 볼 것, 변경 화면의 합치기 전 점검, 일지에서 「이 대화 이어서」, 본문 15px · 바탕 하나 · 키캡 안내의 새 화면. 4.16 은 작은 결함 넷, 4.16.1 은 터미널 · 잠금 · 에이전트 도구의 결함 78건.
- **적은 말과 한 일을 견주고, 새 오늘 화면** (4.14) — 일지에 적은 명령을 대화의 실행 기록과 견주기, PR 영수증 GitHub Action, 옆 대화가 고친 파일 알림, 볼 것의 수 · 지난 7일 · 구석의 하늘로 시작하는 오늘 화면, 바깥 날씨(기본 꺼짐), 서늘한 밝은 테마.
- **개발자와 AI 사용자가 사랑할 만하게** (4.13) — 이 프로젝트에 켜진 설치가 있을 때만 「연결됨」, `plan_update` 로 항목 · 결정 · 확인 결과 남기기, Cursor · Gemini CLI 에 기록 도구 등록, 「내가 본 뒤로」, 잠자기 막기, 예외가 먼저인 다섯 화면. 4.13.1 은 ⌘Q 로 꺼도 정리하고 끝나게, 4.13.2 는 터미널의 그림 미리보기가 버벅이지 않게.
- **에이전트가 앞서가도 병목이 되지 않게** (4.12) — Windows 에서도 플러그인의 MCP 도구, 확인 명령 없이 닫으면 한 번 짚기, 자동 모드가 막은 행동 · 새 기다림, 받기만 한 파일은 「통과 뒤 바뀜」 이 아님, 많은 양에도 조용한 화면. 4.12.1 은 Windows 업데이트가 「종료하지 못했습니다」 로 멈추지 않게.
- **더 정확하고 조용하고 빠르게** (4.11) — Claude Code 를 위한 터미널(⇧↩ 줄바꿈 · 세션 이름은 대화 제목 · 큰 출력에도 멈추지 않기 · 걸러서 들어가는 붙여넣기), ⌘J 한 번에 기다리는 세션, 오늘은 한 기둥, 정확한 diff 와 「봤음」, 확인 명령 「셸에서 돌리기」, Claude Code 테마 파일
- **Windows 설치 · 업데이트를 다듬고** (4.11.2) — 받는 동안 % 막대 · 바꾸는 동안 「새 버전으로 바꾸고 있어요」, 터미널의 claude 가 돌면 기다렸다가 바꾸기, 업데이트가 세션을 크래시로 적지 않기, Ocul 모양의 설치 파일(그림 · 환영 문구 · 「Ocul 바로 열기」).
- **맥과 윈도우를 오가며 써도** (4.10) — 다른 기기에서 받은 ✓ 는 「여기선 아직」(결과 줄 끝에 돌린 OS), 오늘 화면의 「이 기기에만」(커밋 안 한 변경 · 안 올린 커밋), 프로젝트 색이 `.oculpm/config.toml` 로 저장소를 따라가기, 옛 판의 앱이 기록 규칙 파일(`journal-spec.md`)을 되돌려 쓰지 않기.
- **Windows 터미널 한글 두 번 · SessionEnd 훅 잘림** (4.9.3) — Alt+V 를 누른 칸에서 한글이 음절마다 두 번 찍히던 것, Claude Code 를 끝낼 때 「Hook cancelled」 로 잘리던 플러그인 훅(0.24초에 끝나고 확인 결과 · 기록은 그 뒤에).
- **Claude 가 일하는 중이면 보낼 말을 줄 세우고** (4.9) — 「Claude 에게 보내기」 가 일하거나 묻는 중이면 기다렸다가 넣기(「지금 끼워 넣기」 ⇧⌘↩), 하위 저장소의 `.gitignore` 따르기, 업데이트 확인은 앱 전체에서 한 번.
- **Windows 에서 가볍게: 터미널 · git · 플러그인 훅** (4.9.2) — 빌드 중에도 밀리지 않는 터미널, git 을 대개 0~1번만 띄우기, 플러그인 훅 세션 시작 20초+ → 2초 안쪽, Visual C++ 재배포 없이 설치.
- **Windows 창 제목줄을 앱과 한 줄로, 터미널은 PowerShell 7** (4.9.1) — 최소화 · 최대화 · 닫기를 윗줄 구석에, `pwsh` 가 있으면 PowerShell 7, 도는 터미널은 닫기 전에 묻기, 「액세스가 거부되었습니다」 로 실패하던 기록.
- **창을 2~6개로 정리하고, 앱 아이콘을 고르고** (4.8) — ⌘O 목록의 칸 모양 단추로 최근 창 2~6개 정리(⌥⌘T 는 6개), 앱 아이콘 아홉 가지(macOS), 시작 창을 칸이 맞는 표로, 줄을 넘긴 터미널 이미지 경로 미리보기, 좁은 창 윗줄은 재서 한 단계씩 접기.
- **⌥Tab 으로 창을 오가고, 창마다 색이 또렷하게** (4.7) — ⌥Tab 창 전환기(톡 누르면 직전 창), 윗줄 전체가 프로젝트 색, 색을 고른 적 없는 프로젝트의 점이 지금 창 색을 따라가던 결함.
- **창을 나란히, 화면은 영수증처럼** (4.6) — ⌥⌘T 로 프로젝트 창 같은 폭으로, VS Code 는 프로젝트마다 따로, 프로젝트 색이 창 전체에, 색은 예외에만 쓰는 「영수증」 원칙(DESIGN.md), 뒤 창이 빈 화면이던 결함.
- **VS Code 와 짝이 된다** (4.5) — 프로젝트 색이 VS Code 제목 표시줄에도, 일지의 변경 파일을 VS Code 로, 확장의 「Ocul 에서 열기」, VS Code 확장 Ocul 0.3.0(패널 · 한 칸 상태 표시줄 · 기다림 알림), 다시 연결되면 업데이트를 바로 찾기(4.5.1).
- **창 여럿 · 터미널 여럿을 손에 붙게** (4.4) — 프로젝트 색(창 맨 위 띠 · 이름 앞 점 · ⌘O 목록), ⌘W 는 터미널 세션부터, 일하는 세션은 닫기 전에 묻기, ⇧⌘[ ] 로 세션 사이, ⌘= ⌘- ⌘0 글자 크기, ⌘O 목록 쳐서 찾기.
- **통과 뒤 바뀜 · 터미널은 몇 칸이든** (4.3) — 확인 명령 ✓ 뒤 다시 저장된 파일을 오늘이 짚고, 재수정 경고(플러그인) · PR 영수증 · 동료의 일지 · 결과 줄, 터미널 칸 나누기 · 찾기, VS Code 로 열기 · 기다리는 창 · VS Code 확장 Ocul 0.2.0(4.3.1 · 4.3.2).
- **여럿에서 고르고, 줄마다 말하고** (4.2) — 같은 일을 worktree 2~4개의 claude 에서 돌려 증거로 고르기, 변경 줄 메모 → Claude(고쳐짐 · 아직 자동), Finder 끌어다 놓기 · 이미지 미리보기, 창은 480pt 까지, 일지 제목 「영역: 무엇을 했다」.
- **Claude 와 주고받기, 이름은 Ocul** (4.1) — 보이는 이름 Ocul(설치 이름은 그대로), Claude 가 기다리면 오늘 화면 한 줄 · OS 알림, MCP 도구 `ask_user` 로 앱에서 답하기, 「Claude 에게 보내기」 · `/goal`, ⌃Tab · ⌥⌘1~9, 첫 실행 안내.
- **다섯 화면, 예외만** (4.0) — 오늘 · 작업 일지 · 계획 · 변경 · 터미널(설정은 ⌘,)만 남기고, 오늘 화면은 확인 명령 실패 · 증거 없는 일지 · 기록 없는 변경 · 막힘 · 사람 몫 결정만 펼칩니다. 계획의 끝은 항목이 아니라 **마지막 확인 결과**(확인 명령의 결과 끝 줄). 앱은 LLM 을 부르지 않고(요약 · 롤업 · 자동화 · 코드 의미 검색을 걷었습니다), 창 하나 = 프로젝트 하나, 규칙 템플릿 v20.
- **기록을 믿을 수 있게** (3.2 → 3.17) — 확인 표시는 확인한 본문의 지문에 묶이고(3.2), 두 프로세스가 같은 일지를 덮지 못하게(3.2), 일지마다 「증거 있음」 등급과 플러그인 판 확인(3.15.1), 계획 머리의 완료 조건 → 확인 명령(3.16), 다음 세션이 지난 일지를 이어받는 시작 훅(3.4), 일지 700건 규모의 찾기·잇기(3.4).
- **남의 저장소를 열어도 안전하게** (3.8 → 3.11) — 저장소 설정만으로는 배경 작업이 돌지 않고, 비밀 마스킹이 늘 켜지고, 심볼릭 링크가 프로젝트 밖에 닿지 못하고, 화면에 CSP, 저장소가 고른 명령은 신뢰한 뒤에만.
- **Windows · Linux 베타** (3.6 → 3.13.7) — CI 러너가 설치 → 실행 → 실제 앱 E2E 를 통과한 OS 만 싣습니다. 배포는 태그 커밋의 CI 통과 → draft → 서명·공증·업데이터 서명 검사 → 공개(3.2).
- **덜어내기** (3.7 → 3.13.6) — 세션(A2A) 화면(3.7), Notion(3.13), 모바일 · 디버거 · 코드 맵 · 원격 테마 갤러리 · VS Code 확장(3.13.6).
- **v2.5 → v2.48** — Claude Code 플러그인(2.5), 영어 화면(2.8), 크롬식 탭(2.9), 인앱 편집기·LSP·디버거·터미널·앱 안 에이전트(2.10 → 2.47), 테마 파일(2.28), 웹의 변경 이력과 개인정보 원장(2.31), 「AI 가 만든 티」 걷기(2.33), 기기 밖으로 나가는 연결을 저장소가 직접 세기(2.43), 서명·공증 빌드(2.45). 이 시기의 주변 화면은 대부분 이후 판에서 걷었습니다.

## 화면 구성

앱의 탭은 셋(지도 · 계획 · 터미널)이고, 설정은 윗줄 끝의 톱니입니다. 지도 위에는 판이 셋 있습니다 — 오늘 · 작업 일지 · 변경. 원칙은 하나 — **예외만 보여 준다.** 처음 켜면 「처음 쓰는 법」 네 쪽이 이 내용을 짧게 보여 주고, 도움말 메뉴와 ⌘K 에서 다시 열 수 있습니다.

<p>
<img src="landing/shots/v4/ko/today.webp" alt="지도: 서울 성수동에 선 프로젝트. 오늘 바뀐 건물과 핀, 왼쪽 「오늘」 판에 볼 것(Claude 의 질문 · 기다림 · 실패한 확인 명령)" width="49%" />
<img src="landing/shots/v4/ko/journal.webp" alt="작업 일지: 판에 일지의 검증과 본문, 지도에는 그 작업이 손댄 파일을 잇는 점선" width="49%" />
<img src="landing/shots/v4/ko/planner.webp" alt="계획: 완료 조건 · 마지막 결과 · 단계별 항목" width="49%" />
<img src="landing/shots/v4/ko/diff.webp" alt="변경: 일지 없는 파일이 먼저, 일지 맡기기, 줄 단위 diff" width="49%" />
</p>

- **지도** (⌘1) — 프로젝트가 실제 동네 위에 섭니다. 폴더는 구역, 파일은 건물입니다. **오늘 바뀐 곳**(오늘 바뀐 건물) / **자주 고치는 곳**(최근 30일의 바뀐 횟수)으로 칠하고, 파일을 가리키는 볼 것은 핀으로 섭니다. 끌고 확대해 가까이 가면 파일 이름이 보이고, 건물을 누르면 그 파일에 다녀간 작업과 최근 커밋, [바뀐 곳 보기]가 나옵니다. 지도 아래의 동네 이름을 누르면 다른 동네로 바꿉니다. 그 위의 판 셋:
  - **오늘** — 맨 위가 **「볼 것 N」** 입니다: Claude 가 물어요(그 자리에서 답합니다) · 기다리는 세션 · 확인 명령 실패 · 실패한 채 끝난 대화 · 통과 뒤 바뀜 · 다른 기기에서 받은 ✓ · 일지 없는 변경 · 약해진 검증 · 막힘 · 다시 볼 때가 된 규칙 · 오래된 규칙이나 플러그인을 쓰는 프로젝트(한 번에 모두 맞추기), 끝에 다음 할 일과 [터미널에서 실행]. 머리의 수는 내 차례(계획의 사람 몫) · 다른 기기에서 온 일지 · 다른 기기에 없는 일지와 계획이고, 0 인 수는 서지 않습니다. 이어서 「검증 없이 끝난 일지」(읽음 · 모두 읽음), 「오늘 지나간 길」(오늘 끝난 작업을 시간순으로 — 일지를 남긴 것과 앱이 읽어 세운 대화). 줄을 가리키면 지도에서 그 파일들이 밝아집니다. `j`/`k` 이동 · `↩` 첫 동작 · `⌘↩` 둘째 동작 · `v` 읽음 · `r` 다음 실행.
  - **작업 일지** — 날짜별 목록에서 줄을 누르면 같은 판에 상세가 열리고, 그 작업이 손댄 파일을 지도의 점선이 잇습니다. 상세는 검증부터 — 돌린 명령과 결과 끝 줄, 없으면 「주장일 뿐이에요」 — 본문, 기록된 파일별 인라인 diff, 관련 일지. 일지 없이 끝난 Claude Code 대화는 「자동」 으로 섭니다: 바꾼 파일 · 확인 명령과 돌아온 결과 · 커밋, 「이 대화 이어서」. 머리의 「계획 … #항목」 은 그 계획 항목으로 갑니다. 일지 검색(`/`)이 여기 삽니다 — 제목 · 파일 · 태그 · 본문, 사라진 코드의 일지는 뒤로.
  - **변경** — 커밋 전 / 최근 커밋의 diff 를 네트워크 없이 줄 단위로, 창 너비를 다 써서. **「일지 없음」**(어느 일지에도 없는 파일)이 먼저 서고 나머지는 일지별로 묶입니다. 윗줄의 「영수증 복사」 가 이 가지의 일과 확인 결과를 PR 설명용 마크다운으로 복사합니다(HTML 한 장으로도 저장). 일지 없는 파일에는 [일지 맡기기]와 [직접 기록]. 한 줄씩 / 나란히, 바뀐 낱말 칠 · 공백 무시 · 생성 파일 접기, 파일마다 「봤음」(`v` — 본 뒤 바뀌면 다시 펼침), 잘린 diff 는 「64 KB / 212 KB 만 보여요」 처럼 숫자로. 줄의 「+」 로 메모를 달아 한 묶음에 Claude 에게 보내면, 그 줄이 바뀌었는지(반영됨 · 아직)가 저절로 붙습니다.
- **계획** (⌘2) — `.oculpm/planner/*.md` 가 원본입니다. 제목 바로 아래 완료 조건 · 확인 명령 · **마지막 확인 결과**(오늘과 같은 네 상태 — 통과 · 실패 · 통과 뒤 바뀜 · 다른 기기에서 통과, 없으면 「아직 안 돌렸어요」), 다음 할 일과 [터미널에서 실행] · [끝까지 (/goal)], 단계별 항목. 확인 명령 옆 [셸에서 돌리기] 는 확인 창에 명령 전문을 보인 뒤 누를 때만 새 셸 세션에서 돌립니다(결과를 줄로 남기는 것은 Claude 몫). 항목 상태는 상자를 눌러 바꾸고, 항목마다 「Claude 에게 보내기」 가 있습니다. 남은 항목이 없는 계획에는 「계획 닫기」(알림의 「되돌리기」 로 다시 열기). `j`/`k` 항목 · `[` `]` 계획 · `↩` 상태 · `r` 다음 실행. 계획을 만들고 고치는 것은 에이전트(`plan_create` · `plan_update`)의 몫입니다.
- **터미널** (⌘3) — 프로젝트 폴더에서 뜨는 앱 안 세션입니다. 창을 닫거나 앱을 끄면 함께 끝나고, 무언가 도는 중이면 먼저 묻습니다. 세션이 하나면 칸 없이 터미널만, 둘 이상이면 위에 탭 줄. Claude Code 가 보내는 상태 신호로 일하는 중 · 기다림 · 끝남을 알고, 세션 이름은 Claude Code 가 보내는 대화 제목입니다. 탭에는 이름과 예외(기다림 · 일지 없음 · 끝남)만 서고, 칸 위의 띠가 기다림 · 일지 없이 끝남 · 끝난 세션의 「다시 열기」 를 알립니다. Claude · Codex 입력에서 Shift+Enter 는 줄바꿈(셸 · vim 에서는 Enter), 고른 출력은 ⌘L 로 Claude 에게, 붙여넣기는 제어 문자를 걷은 뒤 들어가고 스크린샷만 든 클립보드는 Claude 가 그림으로 읽습니다. ⌘D · ⇧⌘D 로 칸을 몇 번이든 나누고(⌥⌘ + 방향키로 이동, ⇧⌘↩ 로 한 칸만 크게, ⌘F 로 찾기), 「나란히 돌리기」 로 같은 일을 worktree 2~4개에서 돌려 고르고, Finder 에서 끌어다 놓으면 경로가 들어가고, 이미지 경로에 올리면 그림이 보입니다.
- **설정** (⌘,) — 한 장의 상태표: 맨 위 「고칠 것 N」, 그 아래 네 칸 — 에이전트(Claude Code 플러그인 · Claude Code 테마 · Codex · MCP 직접 등록) · 이 프로젝트(규칙 파일 · 위치 · 캐시 다시 만들기) · 모양(테마 · 글자 크기 · 앱 아이콘) · 앱(언어 · 파일 열기 · 업데이트 · 로그 폴더 · 캐시 정리). Claude Code 테마는 Claude Code 의 화면 색을 Ocul 터미널에 맞추는 파일(`~/.claude/themes/ocul.json`)을 앱이 관리하는 줄이고, 고르는 것은 Claude 안의 `/theme` 입니다. 에이전트 칸에는 플러그인이 이 프로젝트에 정말 붙었는지(꺼짐 · 다른 프로젝트에만 · 앱을 못 찾음)와 「일지가 안 와요」 진단, Cursor · Gemini CLI 의 기록 도구 등록이 있고, 앱 칸의 「잠자기 막기」 는 Claude 가 일하는 동안만 기기가 잠들지 않게 합니다(macOS · Windows).
- **시작 창** — 프로젝트가 없는 창입니다. 최근 프로젝트와 폴더 열기 — 폴더를 고르면 그 창이 그 프로젝트가 됩니다. 목록에서 빼기(×)는 기록 폴더(.oculpm)도 휴지통으로 보낼 수 있습니다.

창 하나가 프로젝트 하나입니다. ⌘1~⌘3 으로 탭을, ⌃Tab · ⌃⇧Tab 으로 지도의 판까지 차례로 돌고, ⌘E 로 다음 볼 것에, ⌘K 로 터미널 세션(기다림 먼저) · 화면 · 동작(단축키 전체 · 폴더 열기 · 편집기에서 열기 · 창 정리) · 프로젝트 · 계획 · 일지를 찾고(초성으로도 — ㅇㅈ → 작업 일지), ⌘J 로 기다리는 세션에 갑니다(가장 오래 기다린 것부터, 다시 누르면 다음 — 이 창에 없으면 기다림이 있는 프로젝트 창을 앞으로). ⌘[ / ⌘] 또는 두 손가락 쓸기로 화면 앞뒤를 오갑니다. ⌘O 는 최근 프로젝트, ⌥⌘1~9 는 최근 순 프로젝트 창(지금 프로젝트에는 번호가 없습니다 · Windows · Linux 는 Alt+1~9), ⇧⌘N 은 새 창(시작 창), ⌘W 는 창 닫기입니다. 한글 자판이 켜져 있어도 j · k · v 같은 한 글자 키가 듣습니다. 윗줄의 프로젝트 이름(▾)을 누르면 프로젝트마다 가장 급한 상태 하나(기다림 N · 확인 실패 · 새 소식 · 실행 중 N · 열림)가 칩으로 섭니다. 화면 언어는 설정 → 앱에서 **한국어 · English** 중에 고릅니다.

## 지원 에이전트

「지원한다」 한 마디에 서로 다른 약속 셋이 섞여 있어 등급으로 나눕니다. 등급은 마케팅 문구가 아니라 코드에서 읽었습니다 — 규칙 파일 어댑터 표(`src-tauri/src/oculpm/agents/`), MCP 등록기(`oculpm/mcp/register.rs` · `mcp/codex.rs`), 훅(`plugin/*/hooks/`).

| 등급 | 뜻 |
|---|---|
| **1 · 규칙 호환** | Ocul 은 그 에이전트가 읽는 규칙 파일만 씁니다 (`AGENTS.md`, `.claude/CLAUDE.md` 블록, `.cursor/rules/*.mdc`, `GEMINI.md` …). 일지는 모델이 규칙을 지키는 만큼만 남습니다. |
| **2 · 구조화 기록** | 에이전트가 `oculpm` MCP 서버의 도구(`journal_write` · `plan_update` …)를 부를 수 있습니다. 등록은 플러그인이 하거나(Claude Code), 안내하거나(Codex), 설정에서 누르면 앱이 적습니다(Cursor · Gemini CLI). |
| **3 · 세션 관측** | Ocul 이 세션 시작·종료를 훅으로 받고, 일지 없이 끝난 대화를 가려냅니다 (Stop 배달 게이트 · `sessions.json`). |

| 에이전트 | 등급 | Ocul 이 하는 일 | 검증 |
|---|---|---|---|
| **Claude Code** | 3 세션 관측 | oculpm 플러그인(훅 · MCP 도구 · 스킬) · `AGENTS.md` + `.claude/CLAUDE.md` 블록 | v3.0.0 · 2026-09-11 |
| **Codex** | 3 세션 관측 | Codex 플러그인(훅 · `~/.codex/config.toml` MCP 등록 안내) · `AGENTS.md`(네이티브, 전용 파일 없음) | v2.37.0 · 2026-09-03 |
| **Gemini CLI** | 2 구조화 기록 | `AGENTS.md` + `GEMINI.md` 블록 · 설정에서 기록 도구(MCP)를 `.gemini/settings.json` 에 등록 | — (v4.13.0 에 더함) |
| **Cursor** | 2 구조화 기록 | `.cursor/rules/ocul-pm.mdc` · 설정에서 기록 도구(MCP)를 `.cursor/mcp.json` 에 등록 | — (v4.13.0 에 더함) |
| **GitHub Copilot** | 1 규칙 호환 | `.github/copilot-instructions.md` 블록 · 설정의 「MCP 직접 등록」이 적는 `.mcp.json` 을 Copilot 도 읽는다(VS Code 문서 기준, Ocul 에서 실측 전) | — (v2.0.0 출시) |
| **Windsurf** | 1 규칙 호환 | `.windsurf/rules/ocul-pm.md` | — (v2.0.0 출시) |
| **Cline** | 1 규칙 호환 | `.clinerules/ocul-pm.md` | — (v2.0.0 출시) |
| **aider** | 1 규칙 호환 | `CONVENTIONS.md` 블록 | — (v2.0.0 출시) |
| **Zed** | 1 규칙 호환 | `.rules` 블록 | — (v2.0.0 출시) |
| **Antigravity** | 1 규칙 호환 | `.agent/rules/ocul-pm.md` | — (v1.11.0 출시) |
| **pi** | 1 규칙 호환 | `AGENTS.md` 만 (전용 파일 없음) | — (v1.11.0 출시) |

읽는 법:

- **검증** 열은 이 저장소의 `CHANGELOG.md` 와 `.oculpm/journal/` 에 그 등급이 **실제로 돌았다**고 적힌 마지막 근거(앱 버전 · 날짜)입니다. `—` 는 코드는 있지만 실측 기록이 없다는 뜻이고, 괄호의 「출시」는 CHANGELOG 에 기능이 실린 버전입니다. 날짜와 버전을 지어내지 않았습니다.
- `AGENTS.md` 는 기록을 켜면 항상 심어집니다. 1등급 에이전트라면 오늘 화면의 「일지 없는 변경」을 가끔 보세요 — 규칙을 잊고 고친 파일이 거기 뜹니다.
- Claude Desktop 의 MCP 원클릭 등록은 4.0 에서 걷었습니다(실연결 기록이 한 번도 없었습니다).
- **플랫폼**: 공식 빌드는 macOS Apple Silicon 과, **베타**인 Windows x64 · Linux x64 입니다(아래 [설치](#설치)). 위 표의 검증 근거는 macOS 빌드에서 나온 것입니다 — Windows·Linux 는 릴리스마다 CI 러너에서 설치 스모크와 실제 앱 E2E 를 통과한 빌드만 나가지만, 사용자 PC 에서의 확인은 아직 쌓이는 중이라 베타로 둡니다. Intel 맥 빌드는 아직 없습니다.

git 백필 시에는 커밋 서명으로 에이전트를 구분합니다.

## Claude Code 플러그인

터미널에서 두 줄이면 기록이 시작됩니다(Claude Code 안에서는 같은 줄을 `/plugin …` 으로):

```
claude plugin marketplace add bunhine0452/Ocul-PM
claude plugin install oculpm@oculpm
```

올릴 때는 `claude plugin update oculpm@oculpm` 한 줄이고, 그다음 열려 있는 Claude 를 다시 시작합니다. 앱의 설정 · 오늘 화면이 이 프로젝트에 무엇이 빠졌는지(설치 · 켜기 · 올리기)에 맞는 줄을 복사해 줍니다. 여러 프로젝트에 깔았다면 오늘이나 설정의 **[모두 맞추기]** 한 번이 규칙과 플러그인을 함께 올립니다 — 직접 고친 규칙은 그대로 둡니다.

Codex 라면 터미널에서 두 줄입니다:

```
codex plugin marketplace add bunhine0452/Ocul-PM
codex plugin add oculpm-codex@oculpm
```

플러그인 하나로 전 프로젝트에 구성되는 것:

- **훅 브리지** — 세션 시작·종료와 Claude 가 사람을 기다리는 순간(Notification)이 실시간 신호로 기록됩니다 (로컬 파일 append 한 줄, 네트워크 없음). 앱은 그 신호로 「오늘」 의 볼 것에 「기다림」 행을 세웁니다. 시작 훅은 최근 계획의 완료 조건 · 확인 명령 · 마지막 확인 결과 · 미완 항목과 마지막 일지 3건을 싣습니다.
- **MCP 도구 8종** — `journal_search` · `journal_read` · `journal_write` · `plan_status` · `plan_update` · `plan_create` · `project_init`(사용자 확인 시 새 프로젝트 추적 시작) · `ask_user`(사람의 결정을 앱의 오늘 화면에 묻고 답을 기다림, 25분 안). 에이전트가 마크다운 규격을 흉내 내는 대신 구조화 도구로 기록해 frontmatter 오류가 원천 차단되고, 쌓인 수백 건을 **작업 시작 전에 되찾습니다** — 그 파일을 예전에 왜 건드렸는지가 검색 한 번으로 나옵니다.
- **커맨드 3종 + 스킬 1종** — `/oculpm:inception`(그다음 → 깊이 네 질문 → 분야의 방법 → 어려운 숫자 목표 → 빨간 확인 명령이 첫 항목인 계획) · `/oculpm:next`(잡은 항목을 `[~]` 로 선점 → 구현 → 확인 명령 → 일지 → 플랜, `until-done` 이면 확인 명령이 통과할 때까지) · `/oculpm:help`, 그리고 도구가 없을 때의 기록 규격 스킬. 겹치던 일곱(self-audit · run-evals · tdd-workflow · standup · board · project_init · project-inception)은 2026-10-28 에, 재수정률을 내리지 못한 redteam 은 2026-12-22 에 걷었습니다.
- `.oculpm` 이 있는 추적 프로젝트에서만 동작하고, 비추적 저장소에는 아무 파일도 만들지 않습니다 — [무엇을 읽고 쓰는지 전체 계약](docs/claude-integration/06-plugin-contract.md).
- 4.0 의 앱 설정에는 프로젝트별 훅 등록 칸이 없습니다 — 플러그인이 그 길이고, 설정의 「에이전트」 칸은 플러그인이 깔렸는지와 설치·업데이트 명령을 보여 줍니다. 그 칸의 「MCP 직접 등록」 은 플러그인 없이 쓰거나 플러그인이 4.12 보다 옛 판일 때 쓰는 우회로로(4.12 부터는 Windows 에서도 플러그인의 MCP 가 뜨니 둘 다 켜면 도구가 두 벌 보입니다), 이 프로젝트의 `.mcp.json` 에 적습니다.


## 설치

[최신 릴리스](https://github.com/bunhine0452/Ocul-PM/releases/latest)에서 OS 에 맞는 파일을 받습니다. 앱 안에 보이는 이름은 Ocul 이고, 설치 파일과 설치된 앱의 이름은 `Ocul-PM` 그대로입니다.

macOS 는 Homebrew 로도 깔립니다(Homebrew 7 은 제3자 tap 을 한 번 신뢰해야 합니다):

```sh
brew tap bunhine0452/tap
brew trust bunhine0452/tap
brew install --cask ocul-pm
```

Windows 의 `winget install KimHyunbin.Ocul` 은 winget-pkgs 심사가 끝나면 됩니다([PR #487242](https://github.com/microsoft/winget-pkgs/pull/487242)).

| OS | 파일 | 요구 사항 | 업데이트 |
| --- | --- | --- | --- |
| **macOS** (Apple Silicon) | `Ocul-PM_x.y.z_aarch64.dmg` | — | 앱 안 자동 |
| **Windows** x64 — 베타 | `Ocul-PM_x.y.z_x64-setup.exe` | Windows 10 2004(빌드 19041) 이상 · 11 | 앱 안 자동 |
| **Linux** x64 — 베타 | `Ocul-PM_x.y.z_amd64.AppImage` | glibc 2.35+ (Ubuntu 22.04 · Debian 12 이후) · libEGL · libGLESv2 · FUSE 2 | 앱 안 자동 |
| **Linux** x64 — 베타 (Debian·Ubuntu) | `Ocul-PM_x.y.z_amd64.deb` | 위와 같음 (FUSE 불필요) | 패키지 관리자 |

**macOS** — `.dmg` 를 열어 `Applications` 로 드래그하면 끝입니다. Apple Developer ID 로 서명하고 공증(notarization)까지 마친 빌드라 내려받아 바로 열 수 있습니다 — `xattr` 로 격리를 벗기는 우회는 더 이상 필요 없습니다.

**Windows (베타)** — 설치 파일을 실행하면 관리자 권한 없이 사용자 폴더에 설치됩니다. 코드 서명이 없는 베타라 처음 실행할 때 SmartScreen 이 「Windows의 PC 보호」 창을 띄우는데, **추가 정보 → 실행** 을 누르면 이어집니다. Windows 10 2004 보다 낮은 버전에서는 설치 파일이 안내하고 멈춥니다.

- Claude Code 플러그인은 4.12 부터 Windows 에서도 기록 도구(MCP)까지 붙습니다. 훅은 Git for Windows(Git Bash)가 있어야 돕니다.

**Linux (베타)** — AppImage 는 `chmod +x Ocul-PM_*_amd64.AppImage` 뒤 실행하면 되고 앱 안에서 자동 업데이트됩니다. FUSE 2 가 필요합니다(Ubuntu 22.04 `sudo apt install libfuse2`, 24.04 는 `libfuse2t64`). deb 는 `sudo apt install ./Ocul-PM_*_amd64.deb` 로 설치하고, 업데이트도 새 `.deb` 를 같은 방법으로 설치합니다 — 앱 안 자동 업데이트 대상이 아닙니다.

Windows·Linux 빌드는 릴리스마다 CI 러너에서 설치 → 실행 → 실제 앱 E2E 를 통과한 것만 올라갑니다. 통과하지 못한 버전에는 그 OS 파일이 없고, 릴리스 노트에 그 사실이 적힙니다. 실제 PC 에서 겪은 문제는 [이슈](https://github.com/bunhine0452/Ocul-PM/issues)로 알려 주세요 — 설정 → 앱의 「로그 폴더」 에 앱 로그가 있습니다. 베타 졸업의 근거가 됩니다.

macOS 는 **파일·다른 앱 데이터 접근 권한**을 물을 수 있습니다. 공증과는 별개 관문이라 공증했다고 사라지지 않습니다 — 왜 그런지와 되돌리는 법은 [문제 해결](https://oculpm.com/wiki/troubleshooting)에 정리해 두었습니다.

앱은 기록을 켜는 자리이자 화면입니다. 이미 `.oculpm/` 이 있는 저장소(동료가 켠 것 · 클라우드 세션)라면 앱 없이도 플러그인의 훅이 움직이지만, 기록 도구(MCP)는 앱에 든 실행 파일(또는 `OCULPM_MCP_BIN` 으로 지정한 것)을 씁니다.

막히는 게 있으면 [위키](https://oculpm.com/wiki)에 흔한 문제와 해법을 모아 두었습니다.

## 데이터는 어디에 있나

```
your-project/
├── AGENTS.md          # 에이전트가 읽는 기록 규칙 (앱이 심고 버전 관리)
└── .oculpm/
    ├── journal/       # 작업 일지 — 원본(SSOT)
    ├── planner/       # 계획 문서
    ├── agents/        # 규칙의 마스터와 일지 규격(journal-spec.md)
    └── index/         # 앱이 관리하는 캐시 · diff 보관
```

SQLite 는 화면을 빨리 그리기 위한 파생 캐시일 뿐이라 언제든 파일에서 다시 만들 수 있습니다(설정 → 이 프로젝트 → 캐시의 「처음부터 다시 만들기」). 3.x 가 만든 `discussion/` · `rollups/` · `automation/` 폴더는 앱이 더 읽지 않지만 지우지도 않습니다. 일지와 diff 에 실수로 섞여 들어간 API 키·토큰·개인키·접속 문자열은 저장 전에 자동으로 가려집니다(`[REDACTED]`). 모양을 아는 것만 가리므로 모든 비밀을 보장하지는 않습니다 — `.oculpm/config.toml` 의 `auto_redact_patterns` 로 패턴을 더할 수 있습니다.

## 기술

Tauri 2 네이티브 앱입니다. Electron 이 아니라서 dmg 가 60MB 를 넘지 않고 콜드 스타트가 1.5초 안에 끝납니다. 백엔드는 Rust(tokio · rusqlite), 프론트는 React 19 + TypeScript. 앱 안에 LLM 클라이언트도, 임베딩 모델도, API 키 저장소도 없습니다 — 화면은 파일에서 결정적으로 그립니다.

## 소스에서 빌드

```bash
git clone https://github.com/bunhine0452/Ocul-PM
cd Ocul-PM
pnpm install
pnpm tauri dev      # 개발 실행
pnpm tauri build    # 그 OS 의 번들 (.dmg · NSIS .exe · AppImage/.deb)
```

Node 18+, pnpm, Rust stable 이 필요하고 macOS 는 Xcode Command Line Tools, Windows 는 MSVC 빌드 도구와 WebView2, Linux 는 [Tauri 의 시스템 의존성](https://v2.tauri.app/start/prerequisites/#linux)(`libwebkit2gtk-4.1-dev` 등)과 `libdbus-1-dev` 도 있어야 합니다.

## 로드맵

- [x] Windows · Linux x64 빌드 — 베타
- [ ] Windows · Linux 베타 졸업 (연속 세 릴리스 E2E 초록 + 사용자 보고 P0 0건)
- [ ] macOS (Intel) — 막던 임베딩 런타임(ONNX)이 4.0 에서 빠졌습니다. 빌드·서명 파이프라인을 더하는 일이 남았습니다
- [ ] 팀 동기화 (옵트인)

## 그리고

이 저장소 자체가 Ocul 로 추적됩니다. `.oculpm/journal/` 을 열면 이 앱을 만드는 동안 에이전트들이 남긴 일지가 그대로 들어 있습니다. 버그와 아이디어는 [이슈](https://github.com/bunhine0452/Ocul-PM/issues)로, 마음에 들면 Star 하나 눌러 주세요.

## 후원

Ocul 은 혼자 만들고 유지합니다. 앱은 앞으로도 무료지만, 만드는 데에는 시간과 비용이 듭니다. 쓰면서 도움이 됐다면 [Ko-fi 에서 커피 한 잔](https://ko-fi.com/beachcombers)을 보내 주셔도 좋습니다 — 일회성도, 매달도 됩니다.

후원해도, 하지 않아도 받는 기능은 똑같습니다. 아래 약속은 그대로입니다.

## 라이선스와 약속

[MIT](LICENSE) © 2026 Kim Hyunbin

**지금 이 저장소에 있는 기능은 영원히 무료·MIT 입니다.** 개인 사용은 회사 안에서든 밖에서든 영구 무료(Free forever for individuals)이고, 유료화는 앞으로 만들 팀 기능(동기화 서버·팀 뷰 — 별도 모듈)에만 적용됩니다. 코어 기능을 유료 모듈로 옮기는 일은 없습니다.

기여는 CLA 없이 [DCO(sign-off)](CONTRIBUTING.md)로 받습니다 — 코어가 영원히 MIT 로 남기 때문에 저작권을 모아둘 이유가 없습니다.
