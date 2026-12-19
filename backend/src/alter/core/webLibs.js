/**
 * Alter 웹 앱이 쓸 수 있는 Altsis 라이브러리(설계: 「Alter 웹 앱 라이브러리·자료 API 설계」 방식 A).
 *
 * 앱 창은 바깥 CDN을 부르지 못한다. 검증해 판을 고정한 라이브러리를 Altsis에 두고, 앱은 주소 없이 이름만 쓴다.
 * 화면(frontend alterUi/alterLibs.ts)이 실행 직전에 같은 출처 파일을 문서 안에 넣는다. 이름 목록은
 * frontend alterUi/alterLibs.json과 같아야 한다(tests/alter/webLibs.test.js가 맞춰 본다).
 * 모델이 CSS·수식 그리기를 처음부터 짜지 않게 해 앱 길이와 비용을 줄이는 것이 목적이다.
 */
export const WEB_LIBS = {
  app: {
    tag: '<link data-alter-lib="app">',
    use: "기본 스타일: .app .card .btn .btn-primary .tabs .tab(.active) .row .stack .spread .grid .badge .progress>span .list .stat .muted, 다크 모드 자동",
  },
  katex: {
    tag: '<script data-alter-lib="katex"></script>',
    use: "수식: katex.render(식, 요소) 또는 renderMathInElement(document.body)",
  },
  chart: {
    tag: '<script data-alter-lib="chart"></script>',
    use: "차트: Chart.js 4 전역 Chart",
    cdn: /\bchart(?:\.umd)?(?:\.min)?\.js\b/i,
  },
  three: {
    tag: '<script data-alter-lib="three"></script>',
    use: "3D: three.js r159 전역 THREE(코어만, 예제 addons 없음)",
    cdn: /\/three(?:\.js)?(?:@[^/]+)?\/(?:[^/]+\/)?(?:build\/)?three(?:\.min)?\.js$/i,
  },
  matter: {
    tag: '<script data-alter-lib="matter"></script>',
    use: "2D 물리: Matter.js 0.20 전역 Matter",
    cdn: /\/matter-js\b|\/matter(?:\.min)?\.js$/i,
  },
  confetti: {
    tag: '<script data-alter-lib="confetti"></script>',
    use: "축하 효과: confetti({ particleCount, spread })",
    cdn: /\bcanvas-confetti\b/i,
  },
};

export const WEB_LIB_NAMES = Object.keys(WEB_LIBS);

const LIB_TAG = /<(?:script|link)\b[^>]*?\bdata-alter-lib\s*=\s*["']?([\w-]+)/gi;

/** 문서가 부르는 라이브러리 중 목록에 없는 이름. */
export const unknownWebLibs = (html) => {
  const names = [...String(html || "").matchAll(LIB_TAG)].map((match) => match[1]);
  return [...new Set(names.filter((name) => !WEB_LIBS[name]))];
};

// 바깥 CDN의 <script src="…"></script>(모듈이 아닌 것). 같은 라이브러리가 Altsis에 있으면 이름 태그로 바꾼다.
const CDN_SCRIPT = /<script\b([^>]*?)\bsrc\s*=\s*["']?((?:https?:)?\/\/[^"'\s>]+)["']?([^>]*)>\s*<\/script\s*>/gi;
const NOT_CORE = /plugin|adapter|addons|examples|controls|loader/i;

/**
 * 모델이 흔히 쓰는 CDN 주소(Chart.js·three.js·Matter.js·canvas-confetti)를 Altsis 라이브러리 태그로 바꾼다.
 * 막힌 창은 바깥 주소를 못 부르므로, 그대로 두면 앱 전체를 다시 쓰게 해야 한다(비용이 앱 한 벌).
 * 판이 다를 수 있어 코어 파일만 바꾸고, 플러그인·예제 addons 주소는 그대로 둔다(그건 여전히 바깥 파일로 걸린다).
 */
export const adoptCdnLibs = (html) => {
  const adopted = [];
  const out = String(html || "").replace(CDN_SCRIPT, (whole, before, url, after) => {
    if (/\btype\s*=\s*["']?module/i.test(before + after) || NOT_CORE.test(url)) return whole;
    const path = url.split(/[?#]/)[0];
    const name = WEB_LIB_NAMES.find((key) => WEB_LIBS[key].cdn?.test(path));
    if (!name) return whole;
    if (!adopted.includes(name)) adopted.push(name);
    return WEB_LIBS[name].tag;
  });
  return { html: out, adopted };
};

/** 도구 결과(다시 쓰기 안내)에만 싣는 라이브러리 안내. 늘 싣는 안내는 늘리지 않는다. */
export const webLibGuide = () =>
  `Altsis 라이브러리는 주소 없이 이름 태그로 부릅니다: ${WEB_LIB_NAMES.map((name) => `${WEB_LIBS[name].tag}(${WEB_LIBS[name].use})`).join("; ")}.`;
