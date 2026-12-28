/**
 * 한글 편집기 묶음(../studio.br, ../engine.br)과 그 버전(src/components/hwp/version.json)을 만든다. 앱을 빌드할 때는 돌지 않고, 편집기를 올릴 때만 사람이 돌린다.
 *
 *   node frontend/hwp/build/build.mjs <이음오피스 폴더>
 *
 * 이음오피스 폴더는 아래 IEUM 커밋을 받아 `npm ci`를 마친 것이다. 그 폴더의 apps/hwp/scripts/build-studio.mjs가 rhwp의 원본을
 * 정해진 커밋에서 받아 두므로 먼저 한 번 돌린다. 여기서는 그 원본에 이음오피스의 패치를 걸고 Altsis의 손잡이(src/plugin.mjs)를 더해 짓는다.
 */
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import zlib from "node:zlib";
import packing from "../pack.js";

const IEUM = "edd18d8fd67160d8bd028fe558f098fd0c225ff5";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "..");
const FRONTEND = path.join(OUT, "..");
const VERSION = path.join(FRONTEND, "src/components/hwp/version.json");

const FONTS = readdirSync(path.join(OUT, "fonts"));

const ieum = path.resolve(process.argv[2] ?? "");
const app = path.join(ieum, "apps/hwp");
const core = path.join(ieum, "vendor/rhwp-core");
const at = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ieum }).toString().trim();
if (at !== IEUM) throw new Error(`이음오피스가 ${IEUM}이 아니라 ${at}입니다`);

const engine = JSON.parse(readFileSync(path.join(core, "package.json"), "utf8"));
const wasm = readFileSync(path.join(core, "rhwp_bg.wasm"));
if (createHash("sha256").update(wasm).digest("hex") !== engine.rhwp.wasmSha256) throw new Error("엔진의 지문이 다릅니다");
const source = path.join(app, "node_modules/.cache/rhwp-studio", engine.rhwp.tag);
const studio = path.join(source, "rhwp-studio");

const fromIeum = createRequire(path.join(app, "package.json"));
const fromFrontend = createRequire(path.join(FRONTEND, "package.json"));
const { build } = await import(pathToFileURL(fromIeum.resolve("vite")).href);
const patches = await import(pathToFileURL(path.join(app, "scripts/rhwp-patches.mjs")).href);

/** 한 자리만 바꾼다. 원본이 달라져 자리를 못 찾으면 멈춘다. */
const swap = (code, find, next) => {
  if (code.split(find).length !== 2) throw new Error(`바꿀 자리가 하나가 아닙니다: ${find}`);
  return code.replace(find, () => next);
};
const EDITS = [
  {
    // 엔진(31MB)은 압축해 두고 보는 화면의 일꾼과 같은 파일을 받는다
    file: /[\\/]rhwp-core[\\/]rhwp\.js$/,
    edit: (code) =>
      swap(code, "module_or_path = new URL('rhwp_bg.wasm', import.meta.url);", "module_or_path = await altsisEngine();") +
      `
async function altsisEngine() {
  const place = "../../rhwp.bin";
  const response = await fetch(new URL(place, import.meta.url));
  if (!response.ok) throw new Error("HWP_LIB " + response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const plain = bytes[0] === 0x1f && bytes[1] === 0x8b ? new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")) : bytes;
  return new Response(plain, { headers: { "Content-Type": "application/wasm" } });
}
`,
  },
  {
    file: /[\\/](apps[\\/]hwp[\\/]src[\\/]main|electron-utils[\\/]src)[\\/][\w-]+\.ts$/,
    edit: (code) => `import { Buffer } from "buffer";\n${code}`,
  },
  {
    // 새 문서로 바뀌면 들고 있던 글도 버린다
    file: /[\\/]studio-plugin[\\/]agent-plugin\.mjs$/,
    edit: (code) => swap(code, "revision += 1\n      contentsMade.length = 0", "revision += 1\n      text = null\n      captionedText = null\n      contentsMade.length = 0"),
  },
  {
    // 싣지 않은 글꼴은 실은 것 가운데 닮은 것으로 그린다
    file: /[\\/]font-rule-projections[\\/]webfont-supply\.ts$/,
    edit: (code) =>
      code.replace(/fonts\/([\w.-]+)\.woff2/g, (all, name) =>
        FONTS.includes(`${name}.woff2`) ? all : `fonts/Noto${/Batang|Myeongjo|Serif/.test(name) ? "Serif" : "Sans"}KR-${/Bold|Black/.test(name) ? "Bold" : "Regular"}.woff2`,
      ),
  },
  {
    // 복구본과 자동 저장은 Altsis가 맡는다. 편집기의 설정은 제 이름으로 둔다.
    file: /[\\/]core[\\/]user-settings\.ts$/,
    edit: (code) =>
      [
        ["recoveryEnabled: true", "recoveryEnabled: false"],
        ["idleSaveEnabled: true", "idleSaveEnabled: false"],
        ["skin: 'default',\n      skinChosen: false", "skin: 'flat',\n      skinChosen: true"],
        ["'rhwp-settings'", "'altsis-hwp-settings'"],
      ].reduce((now, [from, to]) => swap(now, from, to), code),
  },
  {
    // 떠날 때 저장을 묻는 것도 Altsis의 일이다. 저장한 뒤에도 편집기는 고친 문서로 안다.
    file: /[\\/]core[\\/]document-dirty-state\.ts$/,
    edit: (code) => swap(code, "windowLike.addEventListener('beforeunload', this.beforeUnloadHandler);", ""),
  },
  {
    file: /[\\/]rhwp-studio[\\/]src[\\/]main\.ts$/,
    edit: (code) =>
      swap(
        code,
        "(window as any).rhwpStudio = {",
        `(window as any).rhwpStudio = {
  altsis: {
    ready: () => initPromise.then(() => {
      if (!rendererInitialized) throw new Error('HWP_ENGINE');
    }),
    load: async (bytes: Uint8Array, name: string) => {
      await loadBytes(bytes, name, null, undefined, { suppressDialogs: true });
      return { pageCount: wasm.pageCount };
    },
    commands: () => registry,
    plugin: (id: string) => plugins.load(id),
    settle: () => flushDeferredPaginationBeforeExplicitOutput(commandServices, 'altsis-save'),
    exportHwp: () => wasm.exportHwp(),
    exportHwpx: () => wasm.exportHwpx(),
    verifyHwp: () => wasm.exportHwpVerify(),
    theme: (mode: 'light' | 'dark') => eventBus.emit('theme-changed', { mode, effective: setThemeMode(mode) }),
  },`,
      ),
  },
];
/** 저장할 때 쓰는 작은 엔진. 곧바로 써야 해서 묶음에 담는다. */
const HWP5 = "virtual:hwp5";
const altsis = {
  name: "altsis",
  enforce: "pre",
  resolveId: (name) => (name === HWP5 ? `\0${HWP5}` : null),
  load: (id) => (id === `\0${HWP5}` ? `export default "${readFileSync(path.join(ieum, "packages/hwp5-wasm/pkg/hwp5_wasm_bg.wasm")).toString("base64")}";` : null),
  transform: (code, id) => EDITS.filter(({ file }) => file.test(id.split("?")[0])).reduce((now, { edit }) => edit(now), code),
};
/** rhwp-shared는 저장소 안의 자리(../../pkg/rhwp.js)로 엔진을 찾는다 */
const sharedEngine = {
  name: "rhwp-shared-engine",
  resolveId(name, importer) {
    const file = importer && /[\\/]rhwp-shared[\\/]/.test(importer) && /^(?:\.\.\/)+pkg\/(.+)$/.exec(name)?.[1];
    return file ? path.join(core, file) : null;
  },
};
/** 이 폴더와, 여기서 끌어다 쓰는 이음오피스 저장 코드가 부르는 패키지를 찾는 곳 */
const PACKAGES = {
  pako: fromFrontend.resolve("pako"),
  buffer: fromFrontend.resolve("buffer/"),
  "@noble/hashes/legacy.js": fromIeum.resolve("@noble/hashes/legacy.js"),
  "@noble/hashes/utils.js": fromIeum.resolve("@noble/hashes/utils.js"),
};
const packages = {
  name: "altsis-packages",
  enforce: "pre",
  resolveId: (name, importer) => (importer && /[\\/](frontend[\\/]hwp|apps[\\/]hwp[\\/]src[\\/]main|electron-utils)[\\/]/.test(importer) && PACKAGES[name]) || null,
};

const plugin = (name) => path.join(app, "studio-plugin", `${name}.mjs`);
const shim = path.join(HERE, "shims/node.mjs");
const dist = mkdtempSync(path.join(tmpdir(), "altsis-hwp-"));
/** 이음오피스가 Node에서 돌리는 저장 코드를 브라우저에서 돌리는 준비 */
const inBrowser = {
  define: {
    "process.resourcesPath": "undefined",
    "process.env.GENOFFICE_HWP5_WASM": "undefined",
    "process.env.GENOFFICE_HWP5_WASM_PATH": "undefined",
  },
  alias: [
    { find: /^(node:)?zlib$/, replacement: path.join(HERE, "shims/zlib.mjs") },
    { find: /^(node:(crypto|fs|path|module)|cfb)$/, replacement: shim },
    { find: "@genoffice/hwp5-wasm", replacement: path.join(ieum, "packages/hwp5-wasm/src/index.ts") },
    { find: "@genoffice/electron-utils/ole2-padding", replacement: path.join(ieum, "packages/electron-utils/src/ole2-padding.ts") },
    { find: "@ieum/main", replacement: path.join(app, "src/main") },
  ],
};
await build({
  configFile: false,
  root: studio,
  base: "./",
  logLevel: "warn",
  define: {
    ...inBrowser.define,
    __APP_VERSION__: JSON.stringify(engine.version),
    // 바깥 주소는 부르지 않는다: 글꼴 CDN도, 편집기에 든 AI도 뺀다
    __RHWP_DISABLE_EXTERNAL_WEBFONTS__: "true",
    __RHWP_HWPCTRL__: "false",
    __RHWP_AI__: "false",
  },
  resolve: {
    alias: [
      ...inBrowser.alias,
      { find: "@ieum/plugin", replacement: path.join(app, "studio-plugin") },
      { find: "@rhwp/hwpctrl/studio-plugin", replacement: path.join(source, "npm/hwpctrl-ocx/src/studio-plugin.mjs") },
      { find: patches.AGENT_PLUGIN_MODULE, replacement: path.join(HERE, "src/plugin.mjs") },
      { find: patches.HANCOM_KEYS_MODULE, replacement: plugin("hancom-keys") },
      { find: patches.HEADER_FOOTER_CELLS_MODULE, replacement: plugin("header-footer-cells") },
      { find: patches.IOS_INPUT_MODULE, replacement: plugin("ios-input") },
      { find: patches.FORMAT_COPY_MODULE, replacement: plugin("format-copy") },
      { find: patches.CELL_EDITS_MODULE, replacement: plugin("cell-edits") },
      { find: patches.CLIPBOARD_HTML_MODULE, replacement: plugin("clipboard-html") },
      { find: patches.PC_FONTS_MODULE, replacement: plugin("pc-fonts") },
      { find: patches.HANGUL_FACES_MODULE, replacement: plugin("hangul-faces") },
      { find: patches.NOTE_TEXT_MODULE, replacement: plugin("note-text") },
      { find: patches.TEXTBOX_EDIT_MODULE, replacement: plugin("textbox-edit") },
      { find: patches.RULER_MARKS_MODULE, replacement: plugin("ruler-marks") },
      { find: patches.SPLIT_WINDOW_MODULE, replacement: plugin("split-window") },
      { find: patches.WHEEL_ZOOM_MODULE, replacement: path.join(ieum, "packages/ui/src/wheel-zoom.ts") },
      { find: "@wasm", replacement: core },
      { find: "@", replacement: path.join(studio, "src") },
    ],
  },
  plugins: [altsis, patches.rhwpPatches(...patches.STUDIO_PATCHES), sharedEngine, packages],
  worker: { format: "es", plugins: () => [altsis, sharedEngine] },
  build: { outDir: dist, emptyOutDir: true, chunkSizeWarningLimit: 4096 },
});
// 읽기만 하는 쪽이 쓰는 일꾼. 엔진(rhwp.js)은 묶음에 든 것을 그대로 부른다.
const [{ output }] = await build({
  configFile: false,
  root: HERE,
  logLevel: "warn",
  define: inBrowser.define,
  resolve: { alias: inBrowser.alias },
  plugins: [altsis, packages],
  build: { write: false, lib: { entry: path.join(HERE, "src/worker.mjs"), formats: ["es"], fileName: "worker" }, rollupOptions: { external: ["./rhwp.js"] } },
});

/** 짓고 나서 쓰지 않는 것: 다른 그리기 엔진(canvaskit), 개발용 사본, 앱 아이콘 */
const LEFT_OUT = /^(rhwp\.(js|d\.ts)|rhwp_bg\.wasm\.d\.ts|favicon\.ico|icons\/|assets\/canvaskit-.*\.wasm$)/;
const filesOf = (dir, base = "") =>
  readdirSync(path.join(dir, base)).flatMap((name) => {
    const file = path.posix.join(base, name);
    return statSync(path.join(dir, file)).isDirectory() ? filesOf(dir, file) : [file];
  });
const files = new Map(filesOf(dist).filter((name) => !LEFT_OUT.test(name)).sort().map((name) => [`studio/${name}`, readFileSync(path.join(dist, name))]));
// 한자 사전은 이음오피스의 build-studio.mjs가 만들어 둔 것이다
for (const name of filesOf(path.join(app, "public/studio/hanja"))) files.set(`studio/hanja/${name}`, readFileSync(path.join(app, "public/studio/hanja", name)));
files.set("rhwp.js", readFileSync(path.join(core, "rhwp.js")));
files.set("worker.js", Buffer.from(output[0].code));
for (const name of ["LICENSE", "NOTICE"]) files.set(name, readFileSync(path.join(OUT, name)));
files.set("LICENSE-rhwp.txt", readFileSync(path.join(source, "LICENSE")));
files.set("THIRD-PARTY-LICENSES-rhwp.md", readFileSync(path.join(source, "THIRD_PARTY_LICENSES.md")));
rmSync(dist, { recursive: true, force: true });

const brotli = (bytes) =>
  zlib.brotliCompressSync(bytes, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: Number(process.env.QUALITY ?? 11), [zlib.constants.BROTLI_PARAM_LGWIN]: 24, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: bytes.length },
  });
const packed = packing.pack(files);
writeFileSync(path.join(OUT, "studio.br"), brotli(packed));
const engineHash = createHash("sha256").update(wasm).digest("hex");
const before = (() => {
  try {
    return JSON.parse(readFileSync(VERSION, "utf8"));
  } catch {
    return {};
  }
})();
if (before.engineSha256 !== engineHash) writeFileSync(path.join(OUT, "engine.br"), brotli(wasm));
// 배포한 파일은 오래 저장되므로, 내용이 바뀌면 주소도 바뀌어야 한다
const contents = createHash("sha256").update(packed);
// 글꼴은 이미 줄어 있어 묶음에 넣지 않고 따로 둔다
for (const name of FONTS.sort()) contents.update(name).update(readFileSync(path.join(OUT, "fonts", name)));
const version = `${engine.version}-${contents.digest("hex").slice(0, 8)}`;
writeFileSync(VERSION, `${JSON.stringify({ version, ieum: IEUM, rhwp: engine.rhwp.commit, engineSha256: engineHash }, null, 2)}\n`);
console.log(`hwp: ${version}, ${files.size} files, ${Math.round(packed.length / 1024)}KB`);
