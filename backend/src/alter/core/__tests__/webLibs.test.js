import fs from "fs";
import path from "path";
import { WEB_LIB_NAMES, unknownWebLibs, webLibGuide } from "../webLibs.js";

// 화면(frontend alterUi/alterLibs.json)이 실제로 넣어 주는 라이브러리와 모델에게 알리는 목록이 같아야 한다.
const FRONTEND_LIBS = path.join(process.cwd(), "../frontend/src/layout/navbar/alterUi/alterLibs.json");

describe("core/webLibs", () => {
  test("모델에게 알리는 이름은 화면이 넣어 주는 라이브러리와 같다", () => {
    const frontend = Object.keys(JSON.parse(fs.readFileSync(FRONTEND_LIBS, "utf8")));
    expect([...WEB_LIB_NAMES].sort()).toEqual([...frontend].sort());
  });

  test("목록에 없는 이름만 골라낸다", () => {
    const html = '<link data-alter-lib="app"><script data-alter-lib=\'jquery\'></script><script data-alter-lib="jquery"></script>';
    expect(unknownWebLibs(html)).toEqual(["jquery"]);
    expect(unknownWebLibs("<script>1</script>")).toEqual([]);
  });

  test("다시 쓰기 안내에 태그 쓰는 법이 실린다", () => {
    expect(webLibGuide()).toContain('<script data-alter-lib="katex"></script>');
  });
});
