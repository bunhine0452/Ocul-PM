# 제3자 고지 · Third-party notices

이 저장소가 옮겨 온 코드의 출처와 사용 허락. 의존성(npm · cargo)의 고지는 각 패키지에 있다.

## Orca — 프로그램 상태 신호(OSC 7501) 해석기

- 옮긴 곳: `src-tauri/src/program_status.rs` (Rust 로 옮겨 씀)
- 원본: <https://github.com/stablyai/orca> `src/shared/program-status/{protocol,osc-scanner}.ts` (커밋 c40f3216)
- 사용 허락: MIT License

```
MIT License

Copyright (c) 2026 Lovecast Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## JetBrains Mono — 기계 글씨의 라틴 글꼴

- 실은 곳: `src/assets/fonts/JetBrainsMono-latin.woff2` (앱 번들, `src/App.css` 의 'JetBrains Mono Latin')
- 원본: <https://github.com/JetBrains/JetBrainsMono> — 파일은 fontsource `@fontsource-variable/jetbrains-mono` 5.2.8 의
  `files/jetbrains-mono-latin-wght-normal.woff2` 를 고치지 않고 옮겼다 (Google Fonts 배포본의 라틴 조각, wght 100~800)
- 사용 허락: SIL Open Font License 1.1 — 전문은 같은 폴더의 `src/assets/fonts/JetBrainsMono-OFL.txt`
- Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono)
