/**
 * 홈페이지 문서에 들어가는 스타일. 앱 화면이 아니라 사람이 만드는 문서의 내용이라(내려받은 파일도 같은 모양으로 열린다)
 * 앱의 테마 변수를 쓰지 않고 여기에 색을 둔다. 대표 색은 <html style="--site: …">에 적는다.
 */
export const SITE_COLORS = ["#1d4ed8", "#0f766e", "#15803d", "#b45309", "#be123c", "#7e22ce", "#334155"] as const;

export const SITE_CSS = `
:root { --site: ${SITE_COLORS[0]}; }
* { box-sizing: border-box; }
body { margin: 0; background: #fff; color: #1f2328; font: 17px/1.7 Pretendard, "Noto Sans KR", system-ui, sans-serif; word-break: keep-all; overflow-wrap: anywhere; }
section { padding: 48px max(24px, calc((100% - 960px) / 2)); }
.cover { padding-block: 88px; background: var(--site); color: #fff; }
h1 { margin: 0 0 12px; font-size: 44px; line-height: 1.2; }
h2 { margin: 0 0 14px; font-size: 28px; line-height: 1.3; }
h3 { margin: 0 0 6px; font-size: 19px; }
p { margin: 0 0 12px; }
ul, ol { margin: 0 0 12px; padding-left: 1.4em; }
a { color: var(--site); }
.cover a { color: inherit; }
img { max-width: 100%; height: auto; border-radius: 12px; vertical-align: top; }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
.cards > div { padding: 20px; border: 1px solid #d0d7de; border-radius: 12px; }
.photo { display: grid; place-items: center; height: 280px; border-radius: 12px; background: color-mix(in srgb, var(--site) 14%, #fff); color: var(--site); font-weight: 700; }
.go { display: inline-block; padding: 11px 22px; border-radius: 9px; background: var(--site); color: #fff; font-weight: 700; text-decoration: none; }
hr { margin: 24px 0; border: 0; border-top: 1px solid #d0d7de; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 10px; border-bottom: 1px solid #d0d7de; text-align: left; vertical-align: top; }
@media (max-width: 640px) {
  section { padding-block: 34px; }
  .cover { padding-block: 60px; }
  h1 { font-size: 33px; }
  h2 { font-size: 24px; }
  .photo { height: 200px; }
}
`;

/** 찾은 곳의 색. 문서에 넣지 않고 고치는 화면에만 칠한다. 문서의 바탕이 어두워도 읽히게 글자색도 정한다. */
export const FIND_CSS = `
::highlight(site-find) { background-color: #ffe58f; color: #1f2328; }
::highlight(site-find-now) { background-color: #ff9d2e; color: #1f2328; }
`;
