import type { TAppSample } from "../../types";
import { NAMES, PRIVATE } from "./names";

export const picker: TAppSample = {
  // 짜임: 왼쪽에 큰 돌림판, 오른쪽에 뽑힌 차례
  id: "app-picker",
  mode: "site",
  app: true,
  group: "run",
  make: () => ({
    name: "발표자 돌림판",
    side: `<span class="dim" id="count"></span>`,
    data: [NAMES],
    html: `<section class="wheel">
<svg id="wheel" viewBox="-210 -210 420 420" role="img" aria-label="이름이 적힌 돌림판"></svg>
<i class="pin"></i>
<button class="title hub" id="spin">돌리기</button>
</section>
<section class="tile stack">
<p class="dim">이번에는</p>
<p class="title who" id="who" aria-live="polite">누구일까요?</p>
<h2>뽑힌 차례</h2>
<ol class="row" id="done"></ol>
<label class="row small"><input type="checkbox" id="again"> 뽑힌 사람도 다시 넣기</label>
<div class="row">
<button class="btn sub" id="reset">처음부터</button>
</div>
<details>
<summary>이름 바꾸기</summary>
<textarea class="field" id="list" rows="6" aria-label="이름, 쉼표나 줄로 나눔"></textarea>
</details>
</section>`,
    foot: PRIVATE,
    css: `
main { grid-template-columns: minmax(0, 1.35fr) minmax(280px, 1fr); align-items: center; }
.wheel { position: relative; width: min(100%, 76vh); margin: auto; aspect-ratio: 1; }
.wheel svg { display: block; width: 100%; height: 100%; transition: transform 4s cubic-bezier(.12, .7, .12, 1); }
.wheel text { font: 700 15px var(--text); dominant-baseline: middle; text-anchor: end; }
.wheel path, .wheel .rim { stroke: var(--paper); stroke-width: 2; } .wheel .rim { fill: none; stroke: var(--ink); stroke-width: 7; }
.pin { position: absolute; left: 50%; top: -1.5%; width: 34px; height: 44px; margin-left: -17px; background: var(--ink); clip-path: polygon(0 0, 100% 0, 50% 100%); }
.hub { position: absolute; left: 50%; top: 50%; width: 25%; aspect-ratio: 1; translate: -50% -50%; border: 6px solid var(--paper); border-radius: 50%; background: var(--ink); color: var(--paper); font-size: clamp(17px, 2.4vw, 28px); }
.who { font-size: clamp(38px, 5.4vw, 72px); color: var(--site); }
#done li { padding: 5px 14px; border-radius: 99px; background: var(--soft); font-weight: 700; } #done:empty::before { content: "아직 없어요"; color: var(--dim); }
input[type=checkbox] { width: 20px; height: 20px; accent-color: var(--site); }
@media (max-width: 800px) { main { grid-template-columns: 1fr; } }`,
    script: `
let names = namesOf("names"), left = [...names], turn = 0, busy = false;
$("#list").value = names.join(", ");
const NS = "http://www.w3.org/2000/svg";
const svg = (tag, more) => { const one = document.createElementNS(NS, tag); Object.entries(more).forEach(([key, value]) => one.setAttribute(key, value)); return one; };
const spot = (angle, far) => [Math.sin(angle) * far, -Math.cos(angle) * far].map((n) => n.toFixed(2)).join(" ");
const draw = () => {
  const size = (Math.PI * 2) / Math.max(1, left.length);
  const parts = left.flatMap((name, i) => {
    // 마지막 칸이 첫 칸과 같은 색이 되지 않게 한다
    const color = (i === left.length - 1 && i % 4 === 0 && i ? 1 : i % 4) + 1;
    const slice = left.length === 1 ? svg("circle", { r: 200 }) : svg("path", { d: "M0 0L" + spot(i * size, 200) + "A200 200 0 " + (size > Math.PI ? 1 : 0) + " 1 " + spot((i + 1) * size, 200) + "Z" });
    slice.style.fill = "var(--c" + color + ")";
    const text = svg("text", { x: 188, y: 0, transform: "rotate(" + (((i + 0.5) * size * 180) / Math.PI - 90) + ")" });
    text.textContent = name.length > 8 ? name.slice(0, 7) + "…" : name;
    text.style.fill = "var(--t" + color + ")";
    text.style.fontSize = Math.min(22, Math.max(9, 420 / left.length)) + "px";
    return [slice, text];
  });
  $("#wheel").replaceChildren(...parts, svg("circle", { r: 203, class: "rim" }));
  $("#count").textContent = left.length + "명 남음";
};
const reset = () => {
  if (busy) return;
  left = [...names];
  $("#done").replaceChildren();
  $("#who").textContent = "누구일까요?";
  draw();
};
$("#spin").onclick = () => {
  if (busy) return;
  if (!left.length) return reset();
  busy = true;
  const pick = Math.floor(Math.random() * left.length), size = 360 / left.length;
  const goal = 360 - (pick + 0.25 + Math.random() * 0.5) * size;
  turn += 360 * 5 + ((goal - (turn % 360) + 360) % 360);
  $("#wheel").style.transform = "rotate(" + turn + "deg)";
  $("#who").textContent = "두근두근";
  setTimeout(() => {
    const name = left[pick];
    $("#who").textContent = name;
    $("#done").append(make("li", "", name));
    ring(660, 990);
    if (!$("#again").checked) left.splice(pick, 1);
    busy = false;
    setTimeout(() => {
      if (busy) return;
      const wheel = $("#wheel");
      wheel.style.transition = "none";
      wheel.style.transform = "rotate(0deg)";
      turn = 0;
      draw();
      wheel.getBoundingClientRect();
      wheel.style.transition = "";
      if (!left.length) $("#spin").textContent = "다시";
      else $("#spin").textContent = "돌리기";
    }, 900);
  }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 100 : 4100);
};
$("#reset").onclick = () => { reset(); $("#spin").textContent = "돌리기"; };
$("#list").onchange = () => { names = $("#list").value.split(/[\\n,]+/).map((name) => name.trim()).filter(Boolean); reset(); };
draw();`,
  }),
};
