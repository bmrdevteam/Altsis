import type { TAppSample } from "../../types";

export const lab: TAppSample = {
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
<table class="log"><thead><tr><th>번</th>
<th>길이</th>
<th>무게</th>
<th>각도</th>
<th>한 번 오가는 시간</th>
</tr>
</thead>
<tbody id="log"></tbody></table>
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
};
