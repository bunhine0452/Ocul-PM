---
name: Ocul
description: The Ocul visual system as committed on the oculpm.com landing (dark Deep Forest family, Persuade surface).
colors:
  accent: "#34d095"
  accent-strong: "#2ac489"
  accent-text: "#5fe0ab"
  on-accent: "#06281c"
  accent-soft: "rgba(52, 208, 149, 0.15)"
  ground: "#121514"
  window: "#191d1b"
  content: "#1b1f1d"
  card: "#232826"
  inset: "#282e2b"
  ink: "#f1f4f1"
  ink-2: "#a6aea8"
  sep: "rgba(255, 255, 255, 0.08)"
  sep-2: "rgba(255, 255, 255, 0.15)"
  warn-text: "#f0b660"
  warn-soft: "rgba(234, 162, 63, 0.16)"
  danger-text: "#f7918a"
  add: "#6cd584"
typography:
  display:
    fontFamily: "Pretendard Landing, Pretendard Variable, Pretendard, Apple SD Gothic Neo, -apple-system, Segoe UI, Malgun Gothic, Noto Sans KR, sans-serif"
    fontSize: "clamp(42px, 5.4vw, 80px)"
    fontWeight: 800
    lineHeight: 1.06
    letterSpacing: "-0.036em"
  headline:
    fontFamily: "Pretendard Landing, Pretendard Variable, Pretendard, Apple SD Gothic Neo, sans-serif"
    fontSize: "clamp(30px, 3.5vw, 50px)"
    fontWeight: 780
    lineHeight: 1.14
    letterSpacing: "-0.034em"
  title:
    fontFamily: "Pretendard Landing, Pretendard Variable, Pretendard, Apple SD Gothic Neo, sans-serif"
    fontSize: "21px"
    fontWeight: 720
    lineHeight: 1.4
    letterSpacing: "-0.02em"
  lede:
    fontFamily: "Pretendard Landing, Pretendard Variable, Pretendard, Apple SD Gothic Neo, sans-serif"
    fontSize: "clamp(18px, 1.5vw, 21px)"
    fontWeight: 400
    lineHeight: 1.65
  body:
    fontFamily: "Pretendard Landing, Pretendard Variable, Pretendard, Apple SD Gothic Neo, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.7
  label:
    fontFamily: "Pretendard Landing, Pretendard Variable, Pretendard, Apple SD Gothic Neo, sans-serif"
    fontSize: "13px"
    fontWeight: 650
    lineHeight: 1.5
  mono:
    fontFamily: "Ocul Mono Hangul, SF Mono, ui-monospace, JetBrains Mono, Menlo, Consolas, monospace"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.75
rounded:
  pill: "999px"
  window: "14px"
  panel: "12px"
  control: "10px"
  tab: "8px"
  inner: "7px"
  small: "6px"
spacing:
  gutter: "32px"
  gutter-phone: "16px"
  container: "1200px"
  section: "152px"
  section-phone: "104px"
  block: "48px"
  stack: "22px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 22px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.accent-strong}"
    textColor: "{colors.on-accent}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 22px"
    height: "48px"
  command-copy:
    backgroundColor: "{colors.window}"
    textColor: "{colors.ink}"
    typography: "{typography.mono}"
    rounded: "{rounded.control}"
    padding: "0 8px 0 16px"
    height: "48px"
  window-tab:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.tab}"
    padding: "0 12px"
    height: "32px"
  window-tab-selected:
    backgroundColor: "{colors.inset}"
    textColor: "{colors.ink}"
  verdict-pill:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.accent-text}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 9px"
  count-badge:
    backgroundColor: "{colors.warn-soft}"
    textColor: "{colors.warn-text}"
    rounded: "{rounded.pill}"
    padding: "1px 7px"
---

# Design System: Ocul

Scope: the last section, **App UI — 영수증**, is the philosophy every desktop-app screen follows (2026-11-04). Everything above it records the Ocul visual system as it was committed on the oculpm.com landing (`landing/home.css`, dark only, a Persuade surface). The landing palette is copied from the desktop app's dark family (`[data-theme="dark"]`, "Deep Forest") in `src/styles/tokens.css`. The app UI uses both the light and dark families from that file; the light family is not recorded here and the landing has no light tokens. **When the app's dark tokens change, the landing's `:root` must change with them.** Page strategy lives in `.impeccable/surfaces/landing-index-html.md`; product truth in `PRODUCT.md`.

## Overview

**Creative North Star: "The Page Is the App"**

The landing is drawn from the same materials as the product. It sits on the app's own deep, green-tinged charcoal, and the hero is the real app window: real 4.1 screens in a frame that works, with tabs you can switch and a question you can answer. Because page and window share one palette, the screenshots sit in the page instead of floating on it.

Everything outside that window stays flat and typographic. Structure comes from hairline rules, a table, a definition list, a three-step timeline and a release list, set in one sans family with mono for anything a terminal or a file would print. There is no decoration. Composition is left-aligned in a 1200px column. Type carries the hierarchy through weight and tight tracking, not color.

**Key Characteristics:**
- One palette shared with the app's dark theme; one green accent.
- One elevated object, the app window. Hairlines everywhere else.
- Left-aligned, single column, generous section spacing (152px).
- Pretendard only, with Hangul inside code routed to Pretendard so mono text keeps its rhythm.
- Motion only responds to the visitor: a tab cross-fade and terminal lines arriving after an answer.

## Colors

A near-black green ground with sheet greys stepped toward light, near-white ink, and a single mint-green accent that stays rare.

### Primary
- **Verdict Mint** (accent): the fill of the primary download button, the outline of the live answer target in the hero window, the hint pill pointing at it, text selection, the focus ring, and the `⏺` marks in the terminal transcript. Text on it is always **Forest Ink** (on-accent).
- **Pressed Mint** (accent-strong): the hover fill of the primary button only.
- **Mint Text** (accent-text): the accent as text on dark sheets. Used for verdict and success marks (the 판정 ✓ pill, the 「sent」 confirmation, the copied state), version numbers in the release list, the 「new」 mark, highlighted `.oculpm/` paths in the folder tree, and the FAQ 「more」 toggle.
- **Mint Wash** (accent-soft): the background of the verdict pill.

### Neutral
- **Forest Ground** (ground): page background, sticky nav background, scrollbar track.
- **Window Sheet** (window): the app frame and its top bar, command-copy boxes, artifact and folder-tree panels, `kbd`.
- **Content Sheet** (content): the window's content area and the terminal screen.
- **Card Sheet** (card): the phone version of the question block and the 「sent」 chip.
- **Inset Sheet** (inset): the selected window tab, the 「copy」 tag inside a command box.
- **Paper Ink** (ink): headings, bold text, primary text.
- **Moss Grey** (ink-2): body copy under headings, nav links, captions, table secondary columns, footers.
- **Hairline** (sep) and **Strong Hairline** (sep-2): every divider, list rule and panel border. sep-2 is for section-opening rules, table headers and control outlines.

### Status (from the app)
- **Amber** (warn-text on warn-soft): the window-tab count badge and the 「Claude 가 물어요」 label, as the app shows them.
- **Added Green** (add): success lines in terminal and artifact text.
- **Danger Text** (danger-text): carried from the app family for parity. Not currently placed on the landing.

### Named Rules
**The One Accent Rule.** Mint fills only the primary action and the live answer target. Everywhere else it appears as text and only for marks that mean "done, passed, new or current". Never use it for decoration, section tints or illustration.

**The Shared Palette Rule.** Every landing color is an app token. A color the app doesn't define doesn't go on the page. The transcript greys (#dfe5e0 text, #8a948d dim, #4a524d box) and the window-light grey (#3a403d) are the only literal values, and they reproduce what a terminal and a macOS frame look like.

## Typography

**Display Font:** Pretendard Landing (a self-hosted variable subset, wght 100–900), falling back to Pretendard, Apple SD Gothic Neo, system UI, Malgun Gothic and Noto Sans KR
**Body Font:** the same family
**Label/Mono Font:** Ocul Mono Hangul → SF Mono, ui-monospace, JetBrains Mono, Menlo, Consolas

**Character:** a single Korean-first grotesque does everything. The variable axis gives fine weight steps (550, 620, 650, 680, 720, 780, 800) so hierarchy can come from weight, not from a second face. Mono is reserved for literal machine text.

### Hierarchy
- **Display** (800, clamp 42–80px, line-height 1.06, -0.036em, `text-wrap: balance`, max 15em): the hero headline only. The closing headline is a sibling at 800, clamp 36–68px, -0.04em.
- **Headline** (780, clamp 30–50px, 1.14, -0.034em, max 16em): one per section.
- **Title** (720, 21px, 1.4, -0.02em): timeline steps. Release titles sit at 700/18px; definition terms and table first columns at 680/17px.
- **Lede** (400, clamp 18–21px, 1.65, Moss Grey, max 34em): the sentence under the hero headline. Section intros are 18px, max 36em.
- **Body** (400, 17px / 16px on phones, 1.7): running text. Secondary text is 15–16px, measure 44–52em.
- **Label** (650, 13px): table headers, button sub-labels, the copy tag, captions. Sentence case, never uppercase.
- **Mono** (0.86em inline; 14px in command boxes and the tree; 12.5px in artifacts; 12–13px for version strings): code, commands, timestamps, versions, paths, transcripts. Ligatures are off.

### Named Rules
**The Keep-All Rule.** Body text sets `word-break: keep-all` with `overflow-wrap: anywhere`, so Korean breaks between words (eojeol), never inside one.

**The Hangul-in-Mono Rule.** Any mono stack starts with Ocul Mono Hangul, a `unicode-range` face that sends only Hangul and CJK punctuation to Pretendard. A system monospace font gives each Hangul syllable two cells, which spreads Korean words apart. Latin text falls through to SF Mono.

**The Weight-Not-Color Rule.** Hierarchy comes from weight and tracking. Headings are Paper Ink; supporting text drops to Moss Grey. No colored headings.

## Layout

A single left-aligned column inside a 1200px container (`max-width: 1200px; padding: 0 32px`), with a 16px gutter at 720px and below. Nothing is centered: headlines, ledes, CTAs, captions and the closing block all hang from the left edge, and line lengths are capped in em (15–16em headlines, 34–52em prose).

Rhythm: 152px above each section (104px on phones), 168px above and 136px below the closing block. Content blocks sit 40–56px below their headline; items in a stack are 18–26px apart. The nav is a 60px sticky bar on the ground with a bottom hairline.

The few multi-column structures are information layouts, not card grids: a three-column timeline under a top rule (gap 48px), a two-column definition list (column gap 64px), a two-column local/tree split (gap 64px) and a 120px + fluid release grid. At 1000px all of these collapse to one column and the nav links hide. At 720px the table becomes stacked rows, CTAs go full width, and the window's live question block moves above the window at a readable size. Short desktop viewports (≤820px tall) tighten the hero top padding to 40px so the window's top bar stays in the first view.

## Elevation & Depth

Flat by default, with depth from tonal sheets (ground → window → content → card → inset) and hairlines. There is one exception, and it is the point: the app window carries a deep, layered shadow and a 1px light ring, so it reads as the one physical object on the page.

### Shadow Vocabulary
- **Window lift** (`box-shadow: 0 0 0 1px rgba(255,255,255,0.09), 0 40px 90px -30px rgba(0,0,0,0.75), 0 12px 30px -12px rgba(0,0,0,0.5)`): the hero app frame only.
- **Screenshot contact** (`box-shadow: 0 14px 30px -18px rgba(0,0,0,0.7)`): a tight, low shadow under the small timeline screenshots, which are also pieces of the app. Not for panels or text blocks.
- **Pointer lift** (`box-shadow: 0 8px 20px -6px rgba(0,0,0,0.6)`): the hint pill floating over the window.
- **Ring as border** (`box-shadow: 0 0 0 1px var(--sep-2)` / `0 0 0 2px var(--accent)`): outlines on overlays positioned over screenshots. These are borders, not elevation.

### Named Rules
**The One Object Rule.** Only app imagery gets lifted. Text panels, the table, the definition list, the tree and the command boxes sit flat on a sheet colour with a hairline border.

## Shapes

Softly rounded, with radius stepping down as elements nest: window 14px → panels (folder tree, phone question block) 12px → buttons, command boxes, screenshots, artifacts 10px → nav CTA, tabs, find box 8px → inner tags and overlay targets 7px → focus ring and terminal box 6px → `kbd` 5px. Pills (999px) are reserved for small status marks: the verdict pill, the count badge, the hint, the amber label. Chevrons are drawn with two borders rotated 45°, not icons. The only other geometry is the three grey window lights (12px circles).

## Components

### Buttons
Quiet and solid, built to be pressed once.
- **Shape:** gently rounded (10px), 48px tall, 22px side padding, 650 weight at 16px, optional 18px SVG icon at a 10px gap and a 13px sub-label.
- **Primary:** Verdict Mint fill and border, Forest Ink text. Since 2026-11-02 the hero's primary action is the plugin command copy (see Command copy), so the download button and the nav CTA are Secondary; a Verdict Mint fill appears at most once per viewport.
- **Hover / Focus:** the fill moves to Pressed Mint over 160ms (ease-out `cubic-bezier(0.16, 1, 0.3, 1)`). Focus is a 2px mint outline at a 3px offset.
- **Secondary:** transparent with a Strong Hairline border and Paper Ink text. On hover it gets a 5% white wash and a 24% border. The nav CTA is the same button at 36px, 14px text, 8px radius.

### Command copy
A button that looks like a shell line: a Window Sheet box with a Strong Hairline border, 48px tall, holding a mono command with a Moss Grey `$ ` prompt and an Inset Sheet 「copy」 tag on the right that turns Mint Text once copied. A two-line variant stacks two commands at 13px. It is how the plugin install is offered. As the hero and closing primary action (`.cmd.is-primary`, 2026-11-02) its border is Verdict Mint and its 「copy」 tag is a Verdict Mint fill with Forest Ink text (Mint Wash with Mint Text once copied).

### Window tabs
Five 32px tabs in the app frame's top bar: Moss Grey text, 8px radius. The selected tab is an Inset Sheet fill with Paper Ink text at 650. An amber count badge (11px, 700, pill) can sit inside a tab. Switching tabs cross-fades the screens over 220ms.

### Lists, table, definitions
- **Timeline:** three columns under a Strong Hairline top rule. Each step has a mono timestamp in Moss Grey inside the title, a screenshot or an artifact panel, and a short paragraph.
- **Table:** collapsed borders; a 13px Moss Grey header row over a Strong Hairline; body rows divided by hairlines with 20px vertical padding. The first column is weighted 680, the second is Moss Grey at 15px, and citations go below at 13px.
- **Definition list:** two columns, each term/description pair opened by a hairline. Term at 680/17px, description Moss Grey at 15.5px.
- **Release list and FAQ:** rows opened by hairlines. FAQ disclosures use a drawn chevron that rotates over 200ms.

### Machine-text panels
Artifacts, the folder tree and the terminal screen share one treatment: a Window or Content sheet, a hairline border, a 10–12px radius, and mono text in transcript grey, with dim lines in #8a948d, success in Added Green and marks in mint. The verdict pill (Mint Text on Mint Wash, 12px/700, pill) is the only chip inside them.

### App window (signature)
The hero object: a 14px-radius Window Sheet frame with Window lift, a 46px top bar (grey lights, project name with a drawn chevron, five tabs, a find box), and a content area held at the 1180:676 ratio of the real screenshots. On the Today screen, transparent buttons outlined with a 2px mint ring sit over the real answer buttons, with a mint hint pill beside them. Answering hides both, shows a 「sent」 chip, switches to the terminal tab, and reveals four transcript lines one after another (280ms each, staggered by 160ms).

## Do's and Don'ts

### Do:
- **Do** take every color from the app's dark family in `src/styles/tokens.css` and update the landing when those tokens change.
- **Do** keep the composition left-aligned in the 1200px container with 32px gutters (16px at ≤720px).
- **Do** keep the app window as the only deeply shadowed object. Divide everything else with hairlines (sep, sep-2).
- **Do** use a real table or definition list when content has two parts, and a hairline-ruled list for sequences.
- **Do** set `word-break: keep-all` on Korean text and begin every mono stack with the Hangul-routing face.
- **Do** keep motion tied to what the visitor does (the 220ms tab cross-fade, transcript lines after an answer) and remove it under `prefers-reduced-motion`.

### Don't:
- **Don't** use glow, gradients, glass or backdrop blur, or pulsing.
- **Don't** fade, slide or animate anything in on scroll or page load.
- **Don't** center a SaaS-style hero, or lay out features as a grid of identical cards.
- **Don't** add uppercase or small-caps eyebrow labels above headings.
- **Don't** fill anything with the accent except the primary action and the live answer target.
- **Don't** introduce a second typeface or a system display face. Pretendard does display, body and labels.

# App UI — 영수증 (Receipt)

Decided 2026-11-04 by the user. It covers every desktop-app surface: the map and its three sheets (Today, Journal, Changes), Planner, Terminal, Settings, the start window, the ⌘K palette, the project list and the dialogs. Tokens live in `src/styles/tokens.css` (light and dark families), the shared pieces in `src/styles/primitives.css` and `src/components/VerdictLine.tsx`. Code comments cite these rules as 「영수증 규칙 N」, so keep the numbering.

**North star: the app hands you a receipt, not a 「다 됐습니다」.** A receipt is plain, exact and printed by the machine that did the work. It does not celebrate. The one line that is wrong is the one you notice, because nothing else on the paper competes with it. The screen should feel the same: calm, aligned and quiet, with the exception standing out because nothing else is shouting. Quality shows as precision (alignment, weight steps, tabular numerals, consistent truncation), never as ornament.

### The six rules

1. **색은 예외에만 (Colour only for exceptions).** Red is a failure or a block, amber is waiting, unverified, changed after a pass, or a person's turn. Passing, connected and current states are a grey ✓ (`.chip.ok` is transparent with a mono ✓). Journal kinds (bug, feature, refactor, chore) are not exceptions: the type badge is neutral and its icon carries the kind, and lists name the kind as the first word of the meta line instead of a coloured dot. A red dot on a bug *fix* used to read as a failure. Diff add/remove colours stay, because they are the diff's own notation. The accent fills only the primary button (rule 3) and focus.
2. **기계 글씨는 고정폭 (Machine text is mono).** Command output, check commands, paths, hashes, versions and clock times are mono with tabular numerals and no ligatures. Anything a person or agent wrote (titles, notes, journal prose) is the sans. Mono is never a costume for "technical".
3. **채운 단추는 화면에 하나 (One filled button per screen).** It is that screen's next action: 「터미널에서 실행」 on Today and Planner, 「일지 맡기기」 on Diff (only while changes no journal mentions exist), the empty state's one action on Journal (「터미널에서 첫 작업 맡기기」, the same first step Today shows). Verbs keep one meaning: 「맡기기」 is for work Claude turns into something (a journal, a push), and handing Claude a file or an entry to look at is always 「Claude 에게 보내기」. Everything else is a regular or quiet button. 「새 일지」 is a regular button, because agents write journals and writing one by hand is the exception.
4. **같은 뜻은 같은 모양 (Same meaning, same shape).** There are four status chips: `danger`, `warn`, neutral, and `hairline` (a state name such as 열림 · 내 차례 · 일지에 있음), plus the grey `ok` ✓. No screen invents its own pill. The class was renamed from `outline` because Tailwind's `outline` utility drew a blue ring on it. A verdict looks the same everywhere (`VerdictLine`: mark · last output line · time, with an optional sub line). Rows that open with a status chip align on one chip column (subgrid), so titles start on the same line.
5. **접힌 것은 숫자로 말한다 (Folded things speak in numbers).** Progress shows as `3/5` in tabular figures, not as bars. Collapsed groups show their count.
6. **움직임은 응답일 때만 (Motion only as a response).** A screen fades in 4px when you switch to it, menus open with a short transition, and the project tint eases when it changes. Nothing loops, pulses or animates on its own, and every motion drops to zero under reduced motion. One-shot entrances must not start invisible while the window is unfocused (`data-app-inactive` exempts them).

### 지도 (Map) — 2026-12-22

Decided by the user on 2026-12-22 (「지도로 가자 지도 진짜 최고다」), then narrowed the same day: 「그냥 랜덤한 지도가 아니라 사용자가 원하는 지역의 위치로」. Plan `project-map-20261222`. It replaces Today's page layout, the journal's two columns, the 「바탕 하나」 ground and the sky. The six rules above stand and keep their numbers.

**The idea.** A project is a neighbourhood you come to know by heart. The ground is a real place the person picked (streets, water, parks and buildings from OpenStreetMap); a folder is a district of it and a file is one real building. A file keeps its building while the project grows, because a map is only useful if you can remember it.

- **땅과 종이 (Land and paper).** Two surfaces, everywhere but the terminal. `.on-land` is the map's own ground (`--map-land`); `.paper` is a white sheet lying on it (`--bg-card`, 12px radius, `--shadow-sheet`). Today, the journal and changes are one sheet over the live map. The planner is two sheets (list, document), settings one, the start window's list one over a still map of the last project's place. Inside a sheet there are no boxes: sections are a name on a hairline and hairline-ruled rows.
- **칠은 뜻이 있을 때만 (Paint means something).** Rule 1 on the map. Unpainted buildings are quiet greys. Green is a file changed today, red one whose conversation ended on a failed check, amber one no journal or conversation mentions. The second view, 「자주 고치는 곳」, swaps those for three steps of one warm ramp. The map's colours never follow the project accent (`data-accent`); only the land takes the project tint.
- **핀은 볼 것 (A pin is something to look at).** `Pin` is one shape in the sheet and on the map, so a row and its place read as the same thing. A pin stands on the map only when the row names files. Red, amber and plain carry a dot; a finished visit is green. A pin whose name would cover another keeps the pin and drops the name.
- **이름표는 겹치지 않는다 (Labels never collide).** Folder names appear when their district is big enough to read and leave when it fills the view; file names come up close. Real place names are limited to rivers, main roads and parks, in their own inks, so they are never mistaken for folders.
- **판이 넓어지면 지도가 비킨다.** Today's sheet is 400 wide, the journal 520, changes as wide as it can while 300 of map is left. When 300 does not fit, Today stacks under the map (36% above) and the other two cover it. The journal sheet is one column: the list, or the entry you opened, with a way back that names where you came from.
- **지도는 응답으로만 움직인다.** Rule 6. The camera moves when you drag, zoom, pick a row or a file, or change the place, 420ms eased and instant under reduced motion. Nothing on the map moves by itself.
- **출처 (Credit).** Wherever a map is drawn, `MapCredit` stands on it: © OpenMapTiles · OpenStreetMap contributors. It is a licence term, not decoration.
- **Tokens.** `--map-*` in `src/styles/tokens.css`, one set for light and one for dark. Canvas code reads them through `paint.readPalette`; no colour is written in `features/map`.

### 원장 (Ledger) — 2026-12-05

Decided by the user after a 44-screenshot critique (plan `trend-gap-20261205`). What still stands:

- **The plan is an outline, not a board.** One column, top to bottom. A phase is its name and `n/m`; items are hairline-ruled rows.
- **A diff line is tinted lightly; the number column says the kind.** Line grounds are faint (`--diff-add-bg` · `--diff-del-bg`), the gutter carries the stronger step (`--diff-*-word`). A file that is wholly added or wholly removed gets no line ground at all: every line would say the same thing.
- **Key hints are keys.** `components/KeyHints` draws the i18n hint line with each key as a `.kbd` and its meaning in grey, on the bottom line of the sheet it belongs to. Hit areas are at least 24px (segment items, text links, plan boxes) without changing how large they look.

### 예보 2판 — 숫자 말 · 키캡 (2026-12-13)

Decided by the user on 2026-12-13 (「시안 맘에들어 진행해」) after the developer-tool survey of plan `dev-bench-20261212`. Plan `sky-redesign-20261206`, decision `numbers-keycaps-one-ground`; mockup artifact `VRv6Uk6qVwLbUszbwA9ngQ`. The six rules above stand and keep their numbers. 지도 replaced its ground, its weekly forecast and the sky; the kit below stays.

- **숫자 말 (Numbers, not mood words).** States are counted, not described: 「실패 1 · 질문 1 · 일지 없음 2」.
- **The sunk surface** (`--bg-inset`) is for search fields, machine panels, the selected row and neutral chips.
- **One section head.** `.sec-head`: 36px, name 15/700, count right after it in mono (`.sec-head-count`), an optional right-hand note (`.sec-head-end`), a hairline under it.
- **키캡 (Keycaps).** `.kbd` is a cap: top face, 1px edge, a 2px skirt underneath, 4px radius, 20px tall, 12px mono, no gloss. One cap per key: ⌘E is two caps (`keyCaps` / `KeyCaps` in `components/KeyHints`). Inside the filled button a cap has no face of its own, only an edge and skirt in the button's text colour at 40%. The key-hint line (`KeyHints`) is a 40px bar at the bottom of its sheet with a hairline above it. With `globals` its right end carries the two keys that work everywhere, 「⌘E 다음 볼 것 · ⌘K 모든 동작」.
- **Buttons.** One filled button per screen (rule 3), 32px. Everything else is a quiet button (`.btn.quiet`, 30px): no border, fill or shadow, body-colour text, a faint fill on hover, a stronger one while pressed, and the focus ring from the keyboard. Bordered toolbar buttons move into ⌘K actions.
- **Machine text.** Latin is the bundled JetBrains Mono (`src/assets/fonts/JetBrainsMono-latin.woff2`, OFL 1.1, the face 'JetBrains Mono Latin'). Hangul inside it is Pretendard ('Pretendard Hangul', a `unicode-range` face), so a Korean phrase in a check line reads at the body's rhythm. Symbols outside the Latin subset (→ ✓ ⌘) fall to the OS mono. Both are app files, so the three OSes show one face. The terminal keeps Menlo + 'D2Coding Term' for its 2:1 grid.

**Tokens (light / dark).** Names are unchanged; only values moved. Code: `src/styles/tokens.css`.

| Role | Token | Light | Dark |
|---|---|---|---|
| Ground (top bar, terminal) | `--bg-content` = `--bg-window` = `--bg-sidebar` | `#f4f7f5` | `#141a18` |
| Paper (sheets, dialogs, menus) | `--bg-card` | `#ffffff` | `#1c2421` |
| Sunk | `--bg-inset` | `#e8eeea` | `#252e2a` |
| Ink / secondary | `--text` / `--text-2` | `#0f1f19` / `#4f5e57` | `#e7ede9` / `#9daba4` |
| Hairline / strong hairline | `--sep` / `--sep-strong` | `#dce4e0` / `#c3cec8` | `#2b3531` / `#3d4944` |
| Accent (filled button, focus) | `--accent` = `--accent-strong`, ink `--text-on-accent` | `#0f5b43`, `#ffffff` | `#45c193`, `#06180f` |
| Failure: text and mark / chip fill / alert band | `--danger-text` / `--danger-soft` / `--danger-band` | `#b3261a` / `#fbe8e4` / `#fcefec` | `#ff8f7c` / `#3b2421` / `#2a1e1b` |
| Waiting: text and mark / chip fill | `--warn-text` / `--warn-soft` | `#875800` / `#fbf0d6` | `#f1bc58` / `#382f1b` |
| Keycap face · edge · skirt · ink | `--kbd-*` | `#ffffff` · `#c7d1cc` · `#dbe2de` · `#2b3a34` | `#2c3632` · `#0d1210` · `#1b221f` · `#d9e1dc` |

The waiting colours sit ΔE 0.01 from the mockup's `#835600` / `#efc060`. That keeps them 0.08 away from the orange and amber project accents (`accent_distinct.test.ts`). `--danger` and `--warn` (the solid fills under `--on-danger` and `--on-warn`) did not move. A failure's text and its mark (✕, a failed station on a plan line) both use `--danger-text`.

**Scale.**

| | Values |
|---|---|
| Type in use | 13 machine text and secondary · 15 body (`--fs-body`) · 17 opened exception and document subheads · 22 document title (`--fs-8`, was 20). 14 is the top bar's chrome only. 12 is for the map's pin numbers and credit. |
| Line height | 1.4 one line (`--lh-line`, the shell default) · 1.65 prose (`--lh-prose`) · 1.3 titles (`--lh-tight`) · 1.75 machine panels (`--lh-machine`) |
| Spacing | 4 · 8 · 12 · 16 · 24 · 40 |
| Radius | 12 paper (`--radius-l`) · 8 machine panel, menu (`--radius-m`) · 6 button, tab, chip (`--radius-s`) · 4 keycap (`--radius-xs`) |
| Height | top bar 44 · alert band 36 (`--alert-h`) · key bar 40 (`--keys-h`) · button 30, filled 32 · section head 36 · ledger row 34 · check row 32 · diff line 22 · keycap 20 |

**특보 (Alert band).** `components/AlertBar`, placed by `ShellV2` directly under the top bar.

- It stands only for a failure (the last check command of a live plan is ✗) or a block (a `[!]` item). Questions, waiting sessions and unverified journals never raise it. The tab counts carry those.
- One 36px line: ✕ and the counts (failures per plan, blocks per item), then the lead case's place and result line in mono, then the time. On the right is 「그리로 가기」 with ⌘E keycaps. The button goes to that case by the same path as ⌘E, so the next ⌘E continues after it.
- It does not stand over the map: the pins and the count on the 「오늘」 tab already say it. The band appears on Planner, Terminal and Settings.
- No motion: it appears and disappears with the data (rule 6).

**How it relates to 「색은 예외에만」 (rule 1).** The band is rule 1 applied to the window chrome. Red reaches the frame only because something failed or is blocked. A calm project has no band, and amber states never raise one. The band's tint is the exception's own surface, not decoration: it is the only coloured strip in the app, and only `--danger-*` may fill it. The accent still fills only the one filled button and focus. Passing stays grey.

**Pending.** The landing palette (`landing/home.css`) copies the app's dark tokens (see the top of this file). It still carries the Deep Forest values from before 12-13 and follows at the next release.

### Refuse (in the app as well)

- Coloured left stripes on rows, cards or callouts. The verdict line's 2px rule was removed for this reason.
- Gradients, glow, glass, sparkles or pulsing status ornaments (the de-AI gate in `pnpm lint:design`).
- Green "success" pills on every row. The exception has to win the page.
- A second filled button competing with the screen's next action.
- Truncating a filename while its folder still has room. Folders shrink to nothing first (`.chg-base` never shrinks).

