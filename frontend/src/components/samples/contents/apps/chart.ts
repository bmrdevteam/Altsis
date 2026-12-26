import type { TAppSample } from "../../types";

export const chart: TAppSample = {
  // 짜임: 왼쪽 좁은 표, 오른쪽 큰 그래프
  id: "app-chart",
  mode: "site",
  app: true,
  group: "study",
  make: () => ({
    name: "그래프 만들기",
    side: `<span class="row" role="group" aria-label="그래프 종류"><button class="chip" data-kind="bar">막대</button>
<button class="chip" data-kind="line">꺾은선</button>
<button class="chip" data-kind="pie">원</button>
<button class="chip" data-kind="dots">그림</button>
</span>`,
    data: [
      { id: "about", title: "그래프 제목과 단위", head: ["제목", "단위"], rows: [["우리 반이 좋아하는 쉬는 시간 놀이", "명"]] },
      { id: "rows", title: "처음 보이는 자료", head: ["이름", "값"], rows: [["공기놀이", "7"], ["그림 그리기", "4"], ["줄넘기", "5"], ["보드게임", "9"], ["책 읽기", "3"]] },
    ],
    html: `<section class="tile stack">
<input class="field name" id="name" aria-label="그래프 제목">
<div class="stack" id="table"></div>
<button class="btn sub" id="more">줄 더하기</button>
<dl id="facts"></dl>
</section>
<section class="tile paper">
<h2 id="title"></h2>
<svg id="chart" viewBox="0 0 800 520" role="img" aria-labelledby="title"></svg>
</section>`,
    foot: "값을 고치면 그래프가 바로 바뀝니다. 화면을 인쇄하면 그래프가 함께 나옵니다.",
    css: `
main { grid-template-columns: minmax(270px, 360px) minmax(0, 1fr); max-width: none; }
.name { font-weight: 700; } .line { display: grid; grid-template-columns: 1fr 84px 44px; gap: 6px; } .line .chip { padding: 0; }
#table { gap: 7px; } dl { display: grid; grid-template-columns: auto 1fr; gap: 6px 16px; margin: 0; padding-top: 12px; border-top: 1px solid var(--line); } dt { color: var(--dim); } dd { margin: 0; font-weight: 700; text-align: right; }
.paper { display: grid; grid-template-rows: auto 1fr; gap: 12px; } .paper h2 { font-size: clamp(22px, 3vw, 38px); text-align: center; } #chart { width: 100%; height: 100%; min-height: 300px; max-height: 68vh; }
#chart text { fill: var(--ink); font: 700 19px var(--text); text-anchor: middle; } #chart .axis { fill: var(--dim); font-weight: 400; font-size: 16px; } #chart .rule { stroke: var(--line); stroke-width: 1; } #chart .path { fill: none; stroke: var(--site); stroke-width: 5; stroke-linejoin: round; } #chart .on { stroke: var(--ink); stroke-width: 1.5; }
@media (max-width: 820px) { main { grid-template-columns: 1fr; } .paper { order: -1; } }`,
    script: `
const [heading, unit = ""] = rowsOf("about")[0] || ["그래프"];
let rows = rowsOf("rows").map(([name, value]) => ({ name, value: Number(value) || 0 })), kind = "bar";
$("#name").value = heading;
const NS = "http://www.w3.org/2000/svg";
const put = (tag, more, text = "") => { const one = document.createElementNS(NS, tag); Object.entries(more).forEach(([key, value]) => one.setAttribute(key, value)); one.textContent = text; $("#chart").append(one); return one; };
const color = (i) => "fill:var(--c" + ((i % 4) + 1) + ")";
const round = (n) => Math.round(n * 10) / 10;
const short = (text) => (text.length > 7 ? text.slice(0, 6) + "…" : text);
const steps = (most) => { const raw = Math.max(most, 1) / 5, ten = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((n) => n * ten).find((n) => n >= raw); return Array.from({ length: Math.ceil(Math.max(most, 1) / step) + 1 }, (_, i) => round(i * step)); };
// 좁은 화면에서는 폭을 줄여 그려 글자가 작아지지 않게 한다
let width = 800;
/** 칸이 좁으면 이름을 두 줄로 */
const names = (list, x, wide) => list.forEach(({ name }, i) => {
  const gap = name.indexOf(" "), half = gap > 0 ? gap : Math.ceil(name.length / 2);
  const parts = name.length * 19 > wide - 6 ? [name.slice(0, half), name.slice(half).trim()] : [name];
  const size = Math.min(19, (wide - 4) / Math.max(...parts.map((part) => part.length)));
  parts.forEach((part, n) => put("text", { x: x(i), y: 472 + n * 22, style: "font-size:" + size + "px" }, part));
});
const axes = (list) => {
  const marks = steps(Math.max(...list.map(({ value }) => value))), top = marks.at(-1), wide = (width - 90) / list.length;
  const y = (value) => 440 - (value / top) * 390, x = (i) => 70 + wide * (i + 0.5);
  marks.forEach((mark) => { put("line", { class: "rule", x1: 62, x2: width - 12, y1: y(mark), y2: y(mark) }); put("text", { class: "axis", x: 34, y: y(mark) + 6 }, mark); });
  names(list, x, wide);
  return { x, y, wide };
};
const KINDS = {
  bar: (list) => { const { x, y, wide } = axes(list); list.forEach(({ value }, i) => { put("rect", { class: "on", x: x(i) - wide * 0.31, y: y(value), width: wide * 0.62, height: 440 - y(value), style: color(i) }); put("text", { x: x(i), y: y(value) - 10 }, value + unit); }); },
  line: (list) => { const { x, y } = axes(list); put("polyline", { class: "path", points: list.map(({ value }, i) => x(i) + "," + y(value)).join(" ") }); list.forEach(({ value }, i) => { put("circle", { class: "on", cx: x(i), cy: y(value), r: 9, style: "fill:var(--site)" }); put("text", { x: x(i), y: y(value) - 20 }, value + unit); }); },
  pie: (list) => {
    const all = list.reduce((sum, { value }) => sum + value, 0), slim = width < 800;
    const cx = slim ? width / 2 : 270, cy = slim ? 180 : 260, far = slim ? 165 : 225;
    let from = 0;
    list.forEach(({ name, value }, i) => {
      const part = all ? value / all : 0, to = from + part, spot = (turn, r) => [cx + Math.sin(turn * Math.PI * 2) * r, cy - Math.cos(turn * Math.PI * 2) * r];
      if (part > 0.999) put("circle", { class: "on", cx, cy, r: far, style: color(i) });
      else if (part) put("path", { class: "on", d: "M" + cx + " " + cy + "L" + spot(from, far).join(" ") + "A" + far + " " + far + " 0 " + (part > 0.5 ? 1 : 0) + " 1 " + spot(to, far).join(" ") + "Z", style: color(i) });
      if (part >= 0.05) { const [x, y] = spot(from + part / 2, far * 0.65); put("text", { x, y: y + 7, style: "fill:var(--t" + ((i % 4) + 1) + ")" }, Math.round(part * 100) + "%"); }
      const x = slim ? 8 + (i % 2) * (width / 2) : 545, y = slim ? 366 + Math.floor(i / 2) * 30 : 90 + i * 42;
      put("rect", { class: "on", x, y, width: 24, height: 24, style: color(i) });
      put("text", { x: x + 34, y: y + 19, style: "text-anchor:start" }, short(name) + " " + value + unit);
      from = to;
    });
  },
  dots: (list) => {
    const most = Math.max(...list.map(({ value }) => value), 1), each = most > 15 ? Math.ceil(most / 12) : 1, high = Math.min(84, 440 / list.length), size = Math.min(high * 0.72, (width - 160) / Math.ceil(most / each));
    list.forEach(({ name, value }, i) => {
      const y = 40 + high * (i + 0.5);
      put("text", { x: 130, y: y + 6, style: "text-anchor:end" }, short(name));
      for (let n = 0; n < Math.round(value / each); n += 1) put("circle", { class: "on", cx: 145 + size * (n + 0.5), cy: y, r: size * 0.42, style: color(i) });
    });
    put("text", { class: "axis", x: width / 2, y: 505 }, "동그라미 하나 = " + each + unit);
  },
};
const draw = () => {
  const list = rows.filter(({ name }) => name), values = list.map(({ value }) => value), all = values.reduce((sum, n) => sum + n, 0);
  $("#title").textContent = $("#name").value;
  width = innerWidth > 820 ? 800 : 440;
  $("#chart").setAttribute("viewBox", "0 0 " + width + " 520");
  $("#chart").replaceChildren();
  if (list.length) KINDS[kind](list);
  const best = list.reduce((top, one) => (!top || one.value > top.value ? one : top), null);
  $("#facts").replaceChildren(...[["모두", round(all) + unit], ["평균", (list.length ? round(all / list.length) : 0) + unit], ["가장 큰 값", best ? best.name : ""]].flatMap(([name, value]) => [make("dt", "", name), make("dd", "", value)]));
  $$("[data-kind]").forEach((button) => button.setAttribute("aria-pressed", button.dataset.kind === kind));
};
const table = () => $("#table").replaceChildren(...rows.map((row, i) => {
  const line = make("div", "line"), name = make("input", "field", "", { value: row.name }), value = make("input", "field", "", { type: "number", min: 0, value: row.value }), out = make("button", "chip", "×");
  name.setAttribute("aria-label", i + 1 + "번째 이름");
  value.setAttribute("aria-label", i + 1 + "번째 값");
  out.setAttribute("aria-label", i + 1 + "번째 줄 지우기");
  name.oninput = () => { row.name = name.value.trim(); draw(); };
  value.oninput = () => { row.value = Math.max(0, Number(value.value) || 0); draw(); };
  out.onclick = () => { rows = rows.filter((one) => one !== row); table(); draw(); };
  line.append(name, value, out);
  return line;
}));
$("#name").oninput = draw;
$("#more").onclick = () => { if (rows.length < 10) rows.push({ name: "새 항목", value: 1 }); $("#more").disabled = rows.length >= 10; table(); draw(); };
$$("[data-kind]").forEach((button) => { button.onclick = () => { kind = button.dataset.kind; draw(); }; });
addEventListener("resize", () => { if (width !== (innerWidth > 820 ? 800 : 440)) draw(); });
table();
draw();`,
  }),
};
