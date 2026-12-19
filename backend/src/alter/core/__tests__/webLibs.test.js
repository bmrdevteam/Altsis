import fs from "fs";
import path from "path";
import { WEB_LIB_NAMES, adoptCdnLibs, unknownWebLibs, webLibGuide } from "../webLibs.js";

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

  // 모델이 흔히 쓰는 CDN 코어 주소는 이름 태그로 바꿔, 앱 전체를 다시 쓰게 하지 않는다.
  test.each([
    ["https://cdn.jsdelivr.net/npm/chart.js", "chart"],
    ["https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js", "chart"],
    ["https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js", "three"],
    ["https://unpkg.com/three@0.150.0/build/three.min.js?v=1", "three"],
    ["https://cdnjs.cloudflare.com/ajax/libs/matter-js/0.19.0/matter.min.js", "matter"],
    ["https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js", "confetti"],
  ])("CDN 주소 %s → %s", (url, name) => {
    const { html, adopted } = adoptCdnLibs(`<head><script src="${url}"></script></head>`);
    expect(adopted).toEqual([name]);
    expect(html).toBe(`<head><script data-alter-lib="${name}"></script></head>`);
  });

  test("모듈·플러그인·예제 addons·모르는 주소는 그대로 둔다", () => {
    const html = [
      '<script type="module" src="https://unpkg.com/three@0.159.0/build/three.module.js"></script>',
      '<script src="https://cdn.jsdelivr.net/npm/chartjs-plugin-datalabels@2"></script>',
      '<script src="https://cdn.jsdelivr.net/npm/three@0.128/examples/js/controls/OrbitControls.js"></script>',
      '<script src="https://code.jquery.com/jquery-3.7.1.min.js"></script>',
      "<script>const chart = 'chart.js';</script>",
    ].join("");
    expect(adoptCdnLibs(html)).toEqual({ html, adopted: [] });
  });
});
