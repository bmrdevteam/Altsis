/** 웹앱: 탐구와 익힘 */
import type { TAppSample } from "../../types";

export const STUDY_APPS: TAppSample[] = [
  {
    // 짜임: 가운데 카드 한 장, 양옆에 쌓이는 두 더미
    id: "app-cards",
    mode: "site",
    app: true,
    group: "study",
    make: () => ({
      name: "낱말 카드",
      side: `<button class="chip" id="turn">뜻을 먼저 보기</button>`,
      data: [
        {
          id: "cards",
          title: "카드",
          head: ["앞", "뒤", "쓰임"],
          rows: [
            ["curious", "궁금해하는", "She is curious about everything."],
            ["borrow", "빌리다", "Can I borrow your pencil?"],
            ["patient", "참을성 있는", "Be patient with yourself."],
            ["decide", "정하다", "We decided to plant a tree."],
            ["honest", "정직한", "Thank you for being honest."],
            ["share", "나누다", "Let's share the work."],
            ["quiet", "조용한", "The library is quiet."],
            ["explain", "설명하다", "Please explain it again."],
            ["brave", "용감한", "It was a brave choice."],
            ["protect", "지키다", "We should protect the river."],
          ],
        },
      ],
      html: `<button class="pile c2" id="no">
<strong id="nos">0</strong>
<span>다시 볼래요</span>
</button>
<section class="deck">
<button class="card" id="card" aria-live="polite"></button>
<p class="dim mid" id="left"></p>
</section>
<button class="pile c1" id="yes">
<strong id="yess">0</strong>
<span>외웠어요</span>
</button>`,
      foot: "카드를 누르면 뒤집힙니다. 자판의 ← → 로 더미에 넣고, 스페이스로 뒤집습니다.",
      css: `
main { grid-template-columns: minmax(110px, 200px) minmax(0, 1fr) minmax(110px, 200px); align-items: center; gap: clamp(12px, 3vw, 44px); }
.pile { display: grid; align-content: center; justify-items: center; gap: 6px; height: min(340px, 50vh); border: 0; border-radius: min(var(--round), 26px); font-weight: 700; } .pile strong { font: var(--weight) clamp(44px, 7vw, 90px)/1 var(--title); }
.pile:hover { scale: 1.02; }
.card { position: relative; display: grid; align-content: center; justify-items: center; gap: 14px; width: 100%; min-height: min(460px, 58vh); padding: 30px 20px; border: var(--edge); border-radius: min(var(--round), 34px); background: var(--paper); box-shadow: var(--drop), 14px 14px 0 -6px var(--soft), 22px 22px 0 -10px var(--c4); color: var(--ink); text-align: center; }
.card b { font: var(--weight) clamp(38px, 6.4vw, 92px)/1.15 var(--title); } .card span { font-size: clamp(17px, 2vw, 24px); color: var(--dim); }
.card[data-back=true] { background: var(--c3); color: var(--t3); } .card[data-back=true] span { color: inherit; }
.card.move { animation: in .28s; } @keyframes in { from { opacity: 0; transform: translateY(26px) rotate(1.5deg); } }
#left { margin-top: 34px; }
@media (max-width: 720px) { main { grid-template-columns: 1fr 1fr; align-content: center; } .deck { grid-column: 1 / -1; grid-row: 1; } .pile { height: 108px; } .card { min-height: 330px; } }`,
      script: `
const cards = rowsOf("cards");
let deck = mix(cards), again = [], known = 0, back = false, flipped = false;
const draw = (move) => {
  const box = $("#card"), one = deck[0];
  box.dataset.back = back;
  if (move) { box.classList.remove("move"); box.getBoundingClientRect(); box.classList.add("move"); }
  $("#nos").textContent = again.length;
  $("#yess").textContent = known;
  $("#yes").disabled = $("#no").disabled = !one;
  if (!one) {
    box.dataset.back = false;
    box.replaceChildren(make("b", "", again.length ? "한 바퀴 끝!" : "모두 외웠어요!"), make("span", "", again.length ? "눌러서 남은 " + again.length + "장 다시 보기" : "눌러서 처음부터"));
    $("#left").textContent = "";
    return;
  }
  const [front, rear, use] = one, shown = back !== flipped ? rear : front;
  box.replaceChildren(make("b", "", shown), make("span", "", back ? use || "" : "눌러서 뒤집기"));
  $("#left").textContent = "남은 카드 " + deck.length + "장";
};
const flip = () => {
  if (deck.length) { back = !back; return draw(); }
  deck = mix(again.length ? again : cards);
  if (!again.length) known = 0;
  again = [];
  draw(true);
};
const put = (good) => { if (!deck.length) return; const one = deck.shift(); if (good) { known += 1; ring(880); } else again.push(one); back = false; draw(true); };
$("#card").onclick = flip;
$("#yes").onclick = () => put(true);
$("#no").onclick = () => put(false);
$("#turn").onclick = () => { flipped = !flipped; back = false; $("#turn").setAttribute("aria-pressed", flipped); draw(); };
addEventListener("keydown", (event) => { if (event.key === "ArrowRight") put(true); if (event.key === "ArrowLeft") put(false); if (event.key === " " && event.target === document.body) { event.preventDefault(); flip(); } });
draw();`,
    }),
  },
  {
    // 짜임: 큰 실험대와 조절판, 아래에 기록표와 그래프
    id: "app-lab",
    mode: "site",
    app: true,
    group: "study",
    make: () => ({
      name: "진자 실험실",
      side: `<span class="dim" id="state"></span>`,
      data: [{ id: "ask", title: "탐구 질문", head: ["질문"], rows: [["진자가 한 번 오가는 시간은 무엇에 따라 달라질까? 길이, 무게, 처음 각도를 하나씩만 바꿔 보자."]] }],
      html: `<section class="tile bench">
<svg viewBox="-220 -20 440 330" role="img" aria-label="흔들리는 진자">
<path class="arc" d="M-200 0H200"/>
<path id="mark" class="mark"/>
<g id="bob"><line y2="200" id="rope"/><circle id="ball" cy="200" r="18"/></g>
</svg>
<p class="title time" id="time">0.00초</p>
</section>
<section class="tile stack">
<p id="ask"></p>
<label>실의 길이 <output id="o-length"></output><input type="range" id="length" min="20" max="200" step="10" value="100"></label>
<label>추의 무게 <output id="o-mass"></output><input type="range" id="mass" min="50" max="500" step="50" value="100"></label>
<label>처음 각도 <output id="o-angle"></output><input type="range" id="angle" min="5" max="60" step="5" value="20"></label>
<div class="row">
<button class="btn" id="go">놓기</button>
<button class="btn sub" id="save">기록하기</button>
</div>
<p class="small dim" id="tip" aria-live="polite"></p>
</section>
<section class="tile notes">
<div class="scroll">
<table class="log"><thead><tr><th>번</th><th>길이</th><th>무게</th><th>각도</th><th>한 번 오가는 시간</th></tr></thead><tbody id="log"></tbody></table>
</div>
<figure>
<svg viewBox="0 0 360 220" id="plot" role="img" aria-label="길이와 시간의 그래프"></svg>
<figcaption class="small dim">가로: 실의 길이(cm), 세로: 한 번 오가는 시간(초)</figcaption>
</figure>
</section>`,
      foot: "공기 저항이 없다고 보고 셈한 가상 실험입니다. 실제로 재어 본 값과 견주어 보세요.",
      css: `
main { grid-template-columns: minmax(0, 1.6fr) minmax(290px, 1fr); }
.bench { position: relative; display: grid; place-items: center; } .bench svg { width: 100%; max-height: 54vh; }
.arc { stroke: var(--ink); stroke-width: 8; } .mark { fill: none; stroke: var(--dim); stroke-width: 2; stroke-dasharray: 5 6; } #rope { stroke: var(--ink); stroke-width: 2.5; } #ball { fill: var(--c1); stroke: var(--ink); stroke-width: 2; }
.time { position: absolute; left: 24px; bottom: 16px; font-size: clamp(26px, 3.6vw, 44px); font-variant-numeric: tabular-nums; }
label { font-weight: 700; } output { float: right; color: var(--site); } input[type=range] { display: block; width: 100%; height: 36px; accent-color: var(--site); }
.notes { grid-column: 1 / -1; display: grid; grid-template-columns: 1.3fr 1fr; gap: 24px; } .scroll { overflow-x: auto; }
.log { width: 100%; border-collapse: collapse; } .log th, .log td { padding: 8px 10px; border-bottom: 1px solid var(--line); text-align: right; font-variant-numeric: tabular-nums; } .log tbody:empty::after { content: "아직 기록이 없어요"; display: table-cell; padding: 12px; color: var(--dim); }
figure { margin: 0; } #plot { width: 100%; } #plot path { fill: none; stroke: var(--line); stroke-width: 1.5; } #plot circle { fill: var(--site); } #plot text { fill: var(--dim); font: 12px var(--text); }
@media (max-width: 860px) { main, .notes { grid-template-columns: 1fr; } }`,
      script: `
const G = 9.81, log = [];
const value = (id) => Number($("#" + id).value);
let angle = 0, speed = 0, clock = 0, last = 0, running = false, before = 0, crossed = [];
$("#ask").textContent = (rowsOf("ask")[0] || [""])[0];
const pull = () => 40 + value("length") * 1.05;
const paint = () => {
  const far = pull();
  $("#rope").setAttribute("y2", far);
  $("#ball").setAttribute("cy", far);
  $("#ball").setAttribute("r", 10 + Math.cbrt(value("mass")) * 1.7);
  $("#bob").setAttribute("transform", "rotate(" + (-angle * 180) / Math.PI + ")");
  $("#time").textContent = clock.toFixed(2) + "초";
};
const label = () => {
  $("#o-length").textContent = value("length") + "cm";
  $("#o-mass").textContent = value("mass") + "g";
  $("#o-angle").textContent = value("angle") + "도";
};
const reset = () => {
  running = false;
  angle = (value("angle") * Math.PI) / 180;
  speed = clock = before = 0;
  crossed = [];
  const far = pull(), x = Math.sin(angle) * far, y = Math.cos(angle) * far;
  $("#mark").setAttribute("d", "M" + -x + " " + y + "A" + far + " " + far + " 0 0 0 " + x + " " + y);
  $("#go").textContent = "놓기";
  $("#state").textContent = "준비";
  $("#save").disabled = true;
  $("#tip").textContent = "「놓기」를 누르고 두 번 오가면 기록할 수 있어요.";
  label();
  paint();
};
const move = (dt) => {
  // 작은 각이라고 어림하지 않고 그대로 셈한다
  speed -= (G / (value("length") / 100)) * Math.sin(angle) * dt;
  const next = angle + speed * dt;
  // 오른쪽으로 가운데를 지나는 때를 잰다
  if (angle < 0 && next >= 0) crossed.push(clock + (dt * -angle) / (next - angle));
  angle = next;
  clock += dt;
};
const period = () => (crossed.length > 1 ? (crossed.at(-1) - crossed[0]) / (crossed.length - 1) : 0);
const frame = (now) => {
  if (!running) return;
  const passed = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (let i = 0; i < 50; i += 1) move(passed / 50);
  if (period() && $("#save").disabled) { $("#save").disabled = false; $("#tip").textContent = "한 번 오가는 데 " + period().toFixed(2) + "초. 기록해 두세요."; }
  paint();
  requestAnimationFrame(frame);
};
const plot = () => {
  const x = (cm) => 36 + (cm / 200) * 312, y = (s) => 190 - (s / 3.2) * 180;
  const grid = [0, 1, 2, 3].map((s) => '<path d="M36 ' + y(s) + 'H348"/><text x="12" y="' + (y(s) + 4) + '">' + s + "</text>").join("") + [0, 50, 100, 150, 200].map((cm) => '<text text-anchor="middle" x="' + x(cm) + '" y="210">' + cm + "</text>").join("");
  $("#plot").innerHTML = grid + log.map((one) => '<circle r="6" cx="' + x(one.length) + '" cy="' + y(one.time) + '"/>').join("");
};
$("#go").onclick = () => {
  if (running) return reset();
  running = true;
  $("#go").textContent = "멈추고 처음으로";
  $("#state").textContent = "흔들리는 중";
  last = performance.now();
  requestAnimationFrame(frame);
};
$("#save").onclick = () => {
  const one = { length: value("length"), mass: value("mass"), angle: value("angle"), time: period() };
  log.push(one);
  const row = make("tr");
  row.append(...[log.length, one.length + "cm", one.mass + "g", one.angle + "도", one.time.toFixed(2) + "초"].map((text) => make("td", "", text)));
  $("#log").append(row);
  plot();
  $("#tip").textContent = "기록했어요. 이번에는 무엇 하나만 바꿔 볼까요?";
};
$$("input[type=range]").forEach((input) => { input.oninput = reset; });
reset();
plot();`,
    }),
  },
  {
    // 짜임: 왼쪽 좁은 표, 오른쪽 큰 그래프
    id: "app-chart",
    mode: "site",
    app: true,
    group: "study",
    make: () => ({
      name: "그래프 만들기",
      side: `<span class="row" role="group" aria-label="그래프 종류"><button class="chip" data-kind="bar">막대</button><button class="chip" data-kind="line">꺾은선</button><button class="chip" data-kind="pie">원</button><button class="chip" data-kind="dots">그림</button></span>`,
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
  },
  {
    // 짜임: 옆으로 흐르는 줄, 위아래로 엇갈린 사건
    id: "app-timeline",
    mode: "site",
    app: true,
    group: "study",
    make: () => ({
      name: "우리 역사 연표",
      side: `<span class="row" id="kinds" role="group" aria-label="갈래 고르기"></span>`,
      data: [
        {
          id: "events",
          title: "사건 (해의 차례대로 적습니다)",
          head: ["해", "갈래", "이름", "설명"],
          rows: [
            ["1377", "문화", "직지 인쇄", "청주 흥덕사에서 금속 활자로 『직지』를 찍었다. 지금 남아 있는 금속 활자 책 가운데 가장 오래되었다."],
            ["1392", "나라", "조선 건국", "이성계가 새 나라를 세우고, 두 해 뒤 한양으로 도읍을 옮겼다."],
            ["1441", "과학", "측우기", "빗물의 양을 재는 기구를 만들어, 지방마다 같은 방법으로 비를 재게 했다."],
            ["1446", "문화", "훈민정음 반포", "세종이 백성이 쉽게 익힐 글자를 만들어 널리 알렸다."],
            ["1592", "나라", "임진왜란", "일본이 쳐들어와 일곱 해 동안 전쟁이 이어졌다. 의병과 수군이 크게 맞섰다."],
            ["1610", "과학", "동의보감 완성", "허준이 여러 의학책을 모아 정리했다. 세 해 뒤 책으로 나왔다."],
            ["1796", "과학", "수원 화성 완공", "거중기 같은 기구를 써서 성을 쌓고, 그 과정을 책으로 자세히 남겼다."],
            ["1861", "과학", "대동여지도", "김정호가 우리 땅을 22첩으로 접어 볼 수 있는 큰 지도로 펴냈다."],
            ["1894", "나라", "동학 농민 운동", "농민들이 잘못된 정치를 바로잡고 외세를 물리치자고 일어섰다."],
            ["1919", "나라", "3·1 운동", "온 나라에서 독립을 외쳤다. 그해 4월 대한민국 임시 정부가 세워졌다."],
            ["1945", "나라", "광복", "8월 15일, 서른다섯 해의 식민 지배에서 벗어났다."],
          ],
        },
      ],
      html: `<section class="river" id="river" tabindex="0" aria-label="연표, 옆으로 넘깁니다">
<ol id="line"></ol>
</section>
<section class="tile look">
<p class="title year" id="year"></p>
<div class="stack">
<h2 id="name"></h2>
<p id="text" aria-live="polite"></p>
</div>
<div class="row">
<button class="btn sub" id="prev">이전</button>
<button class="btn" id="next">다음</button>
</div>
</section>`,
      foot: "사건을 누르거나 「다음」으로 넘깁니다. 줄 위의 숫자는 앞 사건에서 지난 햇수입니다.",
      css: `
main { grid-template-rows: 1fr auto; max-width: none; padding-inline: 0; }
.river { overflow-x: auto; min-height: 380px; } #line { position: relative; display: flex; width: max-content; min-width: 100%; height: 100%; min-height: 380px; padding: 0 max(24px, 6vw); }
#line::before { content: ""; position: absolute; left: 0; right: 0; top: calc(50% - 4px); height: 8px; background: var(--ink); }
#line li { position: relative; display: grid; grid-template-rows: 1fr 1fr; width: 174px; } #line li:nth-child(even) button { grid-row: 2; align-self: start; margin-top: 34px; } #line li:nth-child(odd) button { align-self: end; margin-bottom: 34px; }
#line li::after { content: ""; position: absolute; left: 50%; top: 50%; width: 24px; height: 24px; translate: -50% -50%; border: 5px solid var(--ink); border-radius: 50%; background: var(--bg); } #line [data-on=true]::after { background: var(--site); scale: 1.5; }
#line small { position: absolute; left: 0; top: calc(50% + 10px); translate: -50%; padding: 1px 8px; border-radius: 99px; background: var(--paper); color: var(--ink); font-size: 13px; z-index: 1; }
#line button { width: 196px; margin-inline: -11px; padding: 14px 16px; border: 0; border-radius: min(var(--round), 16px); text-align: left; transition: translate .2s; } #line button b { display: block; font: var(--weight) 30px/1.1 var(--title); } #line button span { font-weight: 700; } #line [data-on=true] button { outline: 4px solid var(--ink); outline-offset: 2px; z-index: 2; } #line [data-off=true] button { opacity: .22; }
.look { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 14px clamp(18px, 4vw, 54px); margin-inline: clamp(14px, 3vw, 36px); min-height: 170px; } .year { font-size: clamp(48px, 8vw, 112px); line-height: 1; color: var(--site); } .look h2 { font-size: clamp(22px, 2.8vw, 34px); }
@media (max-width: 760px) { .look { grid-template-columns: 1fr; } }`,
      script: `
const events = rowsOf("events"), kinds = [...new Set(events.map(([, kind]) => kind))];
let at = 0, only = "";
const items = events.map(([year, kind, name], i) => {
  const item = make("li"), button = make("button", tone(kinds.indexOf(kind)).trim());
  button.append(make("b", "", year), make("span", "", name));
  button.onclick = () => go(i);
  item.append(button);
  const gap = i ? Number(year) - Number(events[i - 1][0]) : 0;
  if (gap > 0) item.append(make("small", "", gap + "년"));
  return item;
});
const shown = (i) => !only || events[i][1] === only;
const go = (i, still) => {
  at = i;
  const [year, kind, name, text] = events[i];
  items.forEach((item, n) => { item.dataset.on = n === i; item.dataset.off = !shown(n); });
  $("#year").textContent = year;
  $("#name").textContent = name + " · " + kind;
  $("#text").textContent = text;
  $("#prev").disabled = !events.slice(0, i).some((_, n) => shown(n));
  $("#next").disabled = !events.some((_, n) => n > i && shown(n));
  if (!still) $("#river").scrollTo({ left: items[i].offsetLeft - $("#river").clientWidth / 2 + 87, behavior: "smooth" });
};
const step = (way) => { for (let i = at + way; events[i]; i += way) if (shown(i)) return go(i); };
$("#prev").onclick = () => step(-1);
$("#next").onclick = () => step(1);
$("#kinds").append(...["", ...kinds].map((kind) => {
  const button = make("button", "chip", kind || "모두");
  button.setAttribute("aria-pressed", kind === only);
  button.onclick = () => { only = kind; $$("#kinds button").forEach((one) => one.setAttribute("aria-pressed", one === button)); go(shown(at) ? at : events.findIndex((_, i) => shown(i))); };
  return button;
}));
addEventListener("keydown", ({ key }) => { if (key === "ArrowRight") step(1); if (key === "ArrowLeft") step(-1); });
$("#line").append(...items);
go(0, true);`,
    }),
  },
];
