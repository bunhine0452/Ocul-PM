// 한 파일 번들 — `vscode` 만 바깥(호스트가 준다). 런타임 의존성은 없다.
import * as esbuild from "esbuild";

const production = process.argv.includes("--production");
await esbuild.build({
  entryPoints: ["src/extension.ts"],
  bundle: true,
  format: "cjs",
  platform: "node",
  target: "node20",
  minify: production,
  sourcemap: !production,
  sourcesContent: false,
  outfile: "dist/extension.js",
  external: ["vscode"],
  logLevel: "warning",
});

// PR 영수증 Action(`action/`) — 같은 모델 코드를 한 파일로. 러너가 저장소에서 바로 읽으므로 번들을
// 커밋한다(`action/index.cjs`). 읽을 수 있게 줄이지 않고, CI 가 원본과 어긋났는지 본다.
await esbuild.build({
  entryPoints: ["../action/src/main.ts"],
  bundle: true,
  format: "cjs",
  platform: "node",
  target: "node20",
  minify: false,
  sourcemap: false,
  outfile: "../action/index.cjs",
  logLevel: "warning",
});
