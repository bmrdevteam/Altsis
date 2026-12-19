import fs from "fs";
import path from "path";
import LIBS from "./alterLibs.json";
import { ALTER_LIB_NAMES, alterLibsIn, resetAlterLibCacheForTest, resolveAlterLibs } from "./alterLibs";

const files: Record<string, string> = {
  "/alter-lib/app@1/app.css": ".card{color:red}",
  "/alter-lib/katex@0.16/katex.min.css": ".katex{}",
  "/alter-lib/katex@0.16/katex.min.js": "var katex={};var s='</script>';",
  "/alter-lib/katex@0.16/auto-render.min.js": "var renderMathInElement=1;",
};
const load = jest.fn(async (url: string) => {
  if (!(url in files)) throw new Error("404");
  return files[url];
});

beforeEach(() => {
  resetAlterLibCacheForTest();
  load.mockClear();
});

describe("Alter 웹 앱 라이브러리", () => {
  it("태그가 없으면 문서를 그대로 둔다", async () => {
    const html = "<html><body>앱</body></html>";
    expect(await resolveAlterLibs(html, load)).toBe(html);
    expect(load).not.toHaveBeenCalled();
  });

  it("이름만 쓴 태그를 같은 출처 파일 내용으로 바꿔 문서 안에 넣는다", async () => {
    const html = '<head><link rel="stylesheet" data-alter-lib="app"><script data-alter-lib="katex"></script></head>';
    const out = await resolveAlterLibs(html, load);
    expect(out).toContain("<style>.card{color:red}</style>");
    expect(out).toContain("<script>var katex={};var s='<\\/script>';</script>");
    expect(out).toContain("renderMathInElement");
    expect(out).not.toContain("data-alter-lib");
  });

  it("같은 라이브러리를 두 번 불러도 한 번만 넣고, 파일은 한 번만 읽는다", async () => {
    const html = '<link data-alter-lib="app"><link data-alter-lib="app">';
    const out = await resolveAlterLibs(html, load);
    expect(out.match(/<style>/g)).toHaveLength(1);
    await resolveAlterLibs(html, load);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("없는 이름이나 못 읽은 파일은 앱 안 오류로 알린다", async () => {
    const out = await resolveAlterLibs('<script data-alter-lib="jquery"></script>', load);
    expect(out).toContain("console.error");
    expect(out).toContain("jquery");
    const failing = jest.fn(async () => {
      throw new Error("404");
    });
    expect(await resolveAlterLibs('<script data-alter-lib="katex"></script>', failing)).toContain("불러오지 못했습니다");
  });

  it("문서가 부르는 이름을 순서대로 찾는다", () => {
    expect(alterLibsIn("<script data-alter-lib='katex'></script><link data-alter-lib=app>")).toEqual(["katex", "app"]);
  });

  it("저장소에 함께 두는 파일은 public/alter-lib에 실제로 있다", () => {
    const own = Object.values(LIBS as Record<string, { files: { path: string; from?: string }[] }>)
      .flatMap((lib) => lib.files)
      .filter((file) => !file.from);
    expect(own.length).toBeGreaterThan(0);
    for (const file of own) expect(fs.existsSync(path.join(process.cwd(), "public/alter-lib", file.path))).toBe(true);
    expect(ALTER_LIB_NAMES).toEqual(expect.arrayContaining(["app", "katex"]));
  });
});
