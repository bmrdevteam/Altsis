/**
 * 발표 묶음을 만드는 esbuild 설정. build.js(화면에 넣을 파일)와 sync.js(가져올 파일 고르기)가 함께 쓴다.
 * 이음오피스 코드는 고치지 않고, 데스크톱에만 있는 것은 여기서 src/의 짧은 대신으로 바꿔 끼운다.
 */
const fs = require("fs");
const path = require("path");

const deckRoot = __dirname;
const own = (file) => path.join(deckRoot, "src", file);

/** 바꿔 끼우는 것: 부르는 이름 → 대신할 파일 */
const STANDINS = [
  [/^node:crypto$/, own("shims/crypto.ts")],
  [/^node:zlib$/, own("shims/zlib.ts")],
  [/^node:(fs|stream\/promises)$/, own("shims/none.ts")],
  [/i18n\/locale$/, own("shims/locale.ts")],
];

/** React 18에서는 함수 컴포넌트가 ref를 props로 받지 못하므로 이름을 바꿔 받는다. */
const PATCHES = [
  [
    /renderer[\\/]SlideCanvas\.tsx$/,
    [
      ["\n  ref,\n", "\n  handleRef: ref,\n"],
      // 빈 자리의 안내 글도 짜임이 정한 크기와 맞춤으로 보인다
      [
        "align={sh.placeholder === 'body' ? 'left' : 'center'}",
        "align={(sh.text?.lines[0]?.align as 'left') ?? (sh.placeholder === 'body' ? 'left' : 'center')}",
      ],
      [
        "fontSize={Math.min(28, Math.max(14, box.h * 0.22))}",
        'fontFamily="Pretendard" fontSize={sh.text?.lines[0]?.runs[0]?.fontSizePx ?? Math.min(28, Math.max(14, box.h * 0.22))}',
      ],
    ],
  ],
  [
    /renderer[\\/]TextEditOverlay\.tsx$/,
    [
      // 빈 칸은 글 없는 글자 하나로 열린다(prompts.ts). 그 글자의 모양을 담은 자리를 만들어 그 안에서 치게 한다.
      [
        "if (run.isBullet || run.text === '') continue\n",
        "if (run.isBullet || (run.text === '' && (paraLines.length > 1 || line.runs.filter((r) => !r.isBullet).length > 1))) continue\n",
      ],
      [
        "const fragment = document.createElement('span')\n",
        "if (!text) {\n          span.appendChild(document.createElement('br'))\n          continue\n        }\n        const fragment = document.createElement('span')\n",
      ],
    ],
  ],
  [
    /pptx-engine[\\/]src[\\/]index\.ts$/,
    [
      // 번호와 그 뒤 빈틈의 너비(글자 크기의 배). 파워포인트의 번호 목록과 같다: 18pt에 27pt, 24pt에 36pt
      ["const BULLET_HANG_EMU = 285750", "export const NUMBER_ROOM = 1.5\nexport const BULLET_HANG_EMU = 285750"],
      // 번호가 글에 붙지 않게 글씨 크기만큼 들인다. 물려받은 들여쓰기가 그보다 좁으면 번호는 두고 글만 민다.
      [
        "        const hang = patch.bulletHangEmu ?? BULLET_HANG_EMU\n",
        `        const room = patch.bullet === 'number' ? Math.round((p.runs[0]?.fontSize ?? 18) * 12700 * NUMBER_ROOM) : 0
        const hang = patch.bulletHangEmu ?? Math.max(BULLET_HANG_EMU, room)
        if (patch.bulletHangEmu == null && p.indent != null && p.indent < 0 && -p.indent < room) {
          p.marL = (p.marL ?? 0) + p.indent + room
          p.indent = -room
          mark('marL')
          mark('indent')
          dirty.indents = true
        }
`,
      ],
    ],
  ],
  // 치는 동안의 번호도 그리는 쪽과 똑같이 센다(typing.ts)
  [/pptx-render[\\/]src[\\/]text-layout\.ts$/, [["class AutoNumCounter {", "export class AutoNumCounter {"]]],
];

const ieumPlugin = (ieumRoot) => {
  const packageFile = (name) => {
    const [, pkg, ...rest] = name.split("/");
    const dir = path.join(ieumRoot, "packages", pkg);
    const { exports: entries } = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
    const entry = entries[rest.length ? `./${rest.join("/")}` : "."];
    return path.join(dir, typeof entry === "string" ? entry : entry.default || entry.import);
  };
  return {
    name: "ieum",
    setup(build) {
      STANDINS.forEach(([filter, file]) => build.onResolve({ filter }, () => ({ path: file })));
      // 라이브러리 안의 require("react")도 앱의 React로 잇는다
      build.onResolve({ filter: /^react$/ }, (args) => (args.kind === "require-call" ? { path: "react", namespace: "app" } : undefined));
      build.onLoad({ filter: /.*/, namespace: "app" }, () => ({ contents: 'export * from "react";', loader: "js" }));
      build.onResolve({ filter: /gallery-previews$/ }, () => ({ path: path.join(ieumRoot, "packages/ui/src/shape-gallery.tsx") }));
      build.onResolve({ filter: /^@genoffice\// }, (args) => ({ path: packageFile(args.path) }));
      build.onResolve({ filter: /^ieum\// }, (args) => ({ path: path.join(ieumRoot, `${args.path.slice(5)}`) }));
      build.onResolve({ filter: /\.md\?raw$/ }, (args) => ({
        path: path.resolve(args.resolveDir, args.path.slice(0, -4)),
        namespace: "raw",
      }));
      build.onLoad({ filter: /.*/, namespace: "raw" }, (args) => ({ contents: fs.readFileSync(args.path, "utf8"), loader: "text" }));
      PATCHES.forEach(([filter, edits]) =>
        build.onLoad({ filter }, (args) => {
          const contents = edits.reduce(
            (text, [from, to]) => {
              if (!text.includes(from)) throw new Error(`바꿀 곳이 없습니다: ${args.path}`);
              return text.replace(from, to);
            },
            fs.readFileSync(args.path, "utf8"),
          );
          return { contents, loader: args.path.endsWith("x") ? "tsx" : "ts" };
        }),
      );
    },
  };
};

exports.deckOptions = (ieumRoot, extra = {}) => ({
  entryPoints: [own("index.ts")],
  bundle: true,
  format: "esm",
  target: "es2020",
  jsx: "automatic",
  charset: "utf8",
  inject: [own("shims/buffer.ts")],
  define: { "process.env.NODE_ENV": '"production"', global: "globalThis" },
  nodePaths: [path.join(deckRoot, "..", "node_modules")],
  // React는 앱의 것을 함께 쓴다. 둘이 되면 화면이 서로 이어지지 않는다.
  external: ["react", "react-dom", "react/jsx-runtime"],
  plugins: [ieumPlugin(ieumRoot)],
  metafile: true,
  logLevel: "warning",
  ...extra,
});
