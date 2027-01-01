/**
 * Altsis의 첫 페이지와 도입 문서를 만든다. prestart·prebuild·pretest가 부르고, 만든 것(public/altsis)은 저장소에 넣지 않는다.
 *
 * 문서 하나는 파일 하나로 끝난다(모양·스크립트·그림·시연 자료를 모두 담는다). 그래야 소유자가 받아 홈페이지 편집기에서 열고 고쳐
 * 그대로 다시 올릴 수 있고, 홈페이지를 보이는 틀(components/sitePage/siteLive.ts)이 막는 요청도 하지 않는다. 글꼴만 밖에서 받는다.
 *
 * 영어판은 en/에 같은 이름으로 있다(글·그림·시연 자료만. 모양과 스크립트는 함께 쓴다). 만든 것도 public/altsis/en에 같은 이름으로 나간다.
 *
 * screens.json은 시연 화면의 그림 목록이다. 앱의 따라 하기·기능 쪽도 읽으므로 함께 내보낸다. 첫 페이지에는 그 시연에 나오는 화면만 담는다.
 */
const esbuild = require("esbuild");
const fs = require("fs");
const path = require("path");

const OUT = path.join(__dirname, "../public/altsis");
const FONTS = [
  "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css",
  "https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400&display=swap",
];
/** 언어마다의 문서. dir은 원본과 만든 것의 자리 */
const EDITIONS = [
  {
    lang: "ko",
    dir: "",
    pages: {
      home: { title: "Altsis", description: "수업부터 기록까지, 학교 일을 한곳에서. 모든 학교를 위한 대안적인 학교 정보 시스템" },
      start: { title: "Altsis 도입", description: "Altsis를 학교에 들이는 방법: 신청, 비용, 관리자 연수, 직접 설치" },
    },
  },
  {
    lang: "en",
    dir: "en",
    pages: {
      home: { title: "Altsis", description: "Your school, all in one place. An alternative school information system for every school" },
      start: { title: "Get Altsis", description: "How to bring Altsis to your school: applying, cost, admin training, and installing it yourself" },
    },
  },
];
const read = (...name) => fs.readFileSync(path.join(__dirname, ...name), "utf8");

/** 문서의 시연(data-scene·data-phone)에 나오는 화면만 추린다 */
const pickScreens = async (html, dir) => {
  const bundled = await esbuild.build({ entryPoints: [path.join(__dirname, "../src/components/screenDemo/scenes.ts")], bundle: true, write: false, format: "cjs" });
  const module = { exports: {} };
  new Function("module", "exports", bundled.outputFiles[0].text)(module, module.exports);
  const scenes = Array.from(html.matchAll(/data-(?:scene|phone)="([\w-]+)"/g), ([, id]) => id);
  const used = new Set();
  scenes.forEach((id) => {
    const { shows, hand = [], boxes = [] } = module.exports.SCENES[id];
    [...shows.map((show) => show[1]), ...hand.map((move) => move[3]), ...boxes.map((box) => box[2])].forEach((screen) => screen && used.add(screen));
  });
  const { ic, L, S } = JSON.parse(read(dir, "screens.json"));
  const picked = { ic: [], L: [], S: {} };
  const [lines, icons] = [new Map(), new Map()];
  const place = (map, list, key, make) => {
    if (!map.has(key)) map.set(key, list.push(make()) - 1);
    return map.get(key);
  };
  used.forEach((id) => {
    if (!S[id]) throw new Error(`screens.json에 없는 화면: ${id}`);
    const l = S[id].l.map((at) =>
      place(lines, picked.L, at, () => (L[at][0] === "s" ? ["s", place(icons, picked.ic, L[at][1], () => ic[L[at][1]]), ...L[at].slice(2)] : L[at])),
    );
    picked.S[id] = { ...S[id], l };
  });
  return JSON.stringify(picked);
};

const script = async (name, html, dir) => {
  const { outputFiles } = await esbuild.build({
    entryPoints: [path.join(__dirname, `${name}.ts`)],
    bundle: true,
    minify: true,
    write: false,
    format: "iife",
    target: "es2020",
    charset: "utf8",
    legalComments: "none",
    define: { "process.env.PUBLIC_URL": '""' },
    plugins: [
      {
        name: "screens",
        setup(build) {
          build.onResolve({ filter: /^altsis:screens$/ }, ({ path: id }) => ({ path: id, namespace: "altsis" }));
          build.onLoad({ filter: /.*/, namespace: "altsis" }, async () => ({ contents: await pickScreens(html, dir), loader: "json" }));
        },
      },
    ],
  });
  return outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
};

const styles = async () => (await esbuild.transform(read("page.css"), { loader: "css", minify: true, charset: "utf8" })).code;

const page = async (name, { lang, dir, pages }) => {
  const { title, description } = pages[name];
  const body = read(dir, `${name}.html`);
  const withPictures = body.replace(/src="((?:posters|covers)\/[\w-]+\.webp)"/g, (all, file) => `src="data:image/webp;base64,${fs.readFileSync(path.join(__dirname, dir, file)).toString("base64")}"`);
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
${FONTS.map((url) => `<link rel="stylesheet" href="${url}">`).join("\n")}
<style>${await styles()}</style>
</head>
<body>
${withPictures.trim()}
<script>${await script(name, body, dir)}</script>
</body>
</html>
`;
};

const main = async () => {
  for (const edition of EDITIONS) {
    const out = path.join(OUT, edition.dir);
    fs.mkdirSync(out, { recursive: true });
    for (const name of Object.keys(edition.pages)) {
      const html = await page(name, edition);
      fs.writeFileSync(path.join(out, `${name}.html`), html);
      console.log(`altsis-site: ${edition.lang} ${name}.html ${Math.round(Buffer.byteLength(html) / 1024)}KB`);
    }
    fs.copyFileSync(path.join(__dirname, edition.dir, "screens.json"), path.join(out, "screens.json"));
  }
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
