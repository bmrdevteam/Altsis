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
    /pptx-engine[\\/]src[\\/]index\.ts$/,
    [
      // 큰 글씨의 번호가 글에 붙지 않게 글씨 크기만큼 들인다
      [
        "patch.bulletHangEmu ?? BULLET_HANG_EMU",
        "patch.bulletHangEmu ?? (patch.bullet === 'number' ? Math.max(BULLET_HANG_EMU, Math.round((p.runs[0]?.fontSize ?? 0) * 12700 * 1.1)) : BULLET_HANG_EMU)",
      ],
    ],
  ],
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
