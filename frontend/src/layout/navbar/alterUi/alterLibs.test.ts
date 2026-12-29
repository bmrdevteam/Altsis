import fs from "fs";
import path from "path";
import LIBS from "./alterLibs.json";
import { ALTER_LIB_NAMES, alterLibRoot, alterLibsIn, resetAlterLibCacheForTest, resolveAlterLibs } from "./alterLibs";

// 파일 주소는 화면이 정하는 정적 경로(alterLibRoot) 아래다.
const files: Record<string, string> = {
  [`${alterLibRoot()}app@1/app.css`]: ".card{color:red}",
  [`${alterLibRoot()}katex@0.16/katex.min.css`]: ".katex{}",
  [`${alterLibRoot()}katex@0.16/katex.min.js`]: "var katex={};var s='</script>';",
  [`${alterLibRoot()}katex@0.16/auto-render.min.js`]: "var renderMathInElement=1;",
};
// CRA의 jest는 시험마다 jest.fn 구현을 지우므로(resetMocks) 보통 함수로 센다.
let calls = 0;
const load = async (url: string) => {
  calls += 1;
  if (!(url in files)) throw new Error("404");
  return files[url];
};

beforeEach(() => {
  resetAlterLibCacheForTest();
  calls = 0;
});

describe("Alter 웹 앱 라이브러리", () => {
  it("태그가 없으면 문서를 그대로 둔다", async () => {
    const html = "<html><body>앱</body></html>";
    expect(await resolveAlterLibs(html, load)).toBe(html);
    expect(calls).toBe(0);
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
    expect(calls).toBe(1);
  });

  it("없는 이름이나 못 읽은 파일은 앱 안 오류로 알린다", async () => {
    const out = await resolveAlterLibs('<script data-alter-lib="jquery"></script>', load);
    expect(out).toContain("console.error");
    expect(out).toContain("jquery");
    const failing = async (): Promise<string> => {
      throw new Error("404");
    };
    expect(await resolveAlterLibs('<script data-alter-lib="katex"></script>', failing)).toContain("불러오지 못했습니다");
  });

  it("못 넣은 라이브러리는 콘솔만이 아니라 앱 창에 보이는 오류 줄로 알린다", async () => {
    const out = await resolveAlterLibs('<script data-alter-lib="jquery"></script>', load);
    expect(out).toContain("data-alter-lib-error");
    expect(out).toContain('role","alert"');
  });

  // 2026-12-19: 배포 전에 열린 탭은 묶인 목록(app·katex)만 알아 three 앱이 검은 화면이었다.
  it("묶인 목록에 없는 이름은 배포된 목록(libs.json)을 다시 읽어 넣는다", async () => {
    let catalogReads = 0;
    const deployed = async (url: string) => {
      if (url === `${alterLibRoot()}libs.json`) {
        catalogReads += 1;
        return JSON.stringify({ newlib: { files: [{ path: "newlib@1/newlib.js", kind: "script" }] } });
      }
      if (url === `${alterLibRoot()}newlib@1/newlib.js`) return "window.NewLib=1;";
      return load(url);
    };
    const out = await resolveAlterLibs('<script data-alter-lib="newlib"></script>', deployed);
    expect(out).toContain("<script>window.NewLib=1;</script>");
    expect(out).not.toContain("data-alter-lib-error");
    await resolveAlterLibs('<script data-alter-lib="newlib"></script><link data-alter-lib="app">', deployed);
    expect(catalogReads).toBe(1);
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
    expect(ALTER_LIB_NAMES).toEqual(expect.arrayContaining(["app", "katex", "chart", "three", "matter", "confetti"]));
  });
});
