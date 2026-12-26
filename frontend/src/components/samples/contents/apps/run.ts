/** 웹앱: 수업 진행 */
import type { TAppSample } from "../../types";
import { NAMES } from "./names";

const PRIVATE = "이름은 이 화면에만 있고 어디에도 보내지 않습니다.";

export const RUN_APPS: TAppSample[] = [
  {
    // 짜임: 화면 가득한 시계. 바탕의 물이 시간만큼 줄고, 아래에 단계가 길이대로 놓인다
    id: "app-timer",
    mode: "site",
    app: true,
    group: "run",
    make: () => ({
      name: "수업 흐름 타이머",
      side: `<span class="dim" id="whole"></span>`,
      data: [
        {
          id: "steps",
          title: "수업 단계",
          head: ["단계", "분", "할 일"],
          rows: [
            ["여는 이야기", "5", "사진을 보고 궁금한 것 한 가지 적기"],
            ["혼자 생각", "3", "내 생각을 공책에 적기"],
            ["모둠 나눔", "12", "서로 다른 의견 두 가지 찾기"],
            ["함께 정리", "15", "모둠마다 1분씩 발표하기"],
            ["돌아보기", "5", "오늘 알게 된 것 한 문장으로 쓰기"],
          ],
        },
      ],
      html: `<section class="tile sea">
<i id="water"></i>
<p class="title step" id="name"></p>
<p class="title clock" id="clock" role="timer"></p>
<p class="todo" id="todo" aria-live="polite"></p>
<div class="row mid">
<button class="btn" id="go">시작</button>
<button class="btn sub" id="more">1분 더</button>
<button class="btn sub" id="skip">다음 단계</button>
<button class="btn sub" id="zero">처음부터</button>
</div>
</section>
<ol class="track" id="track"></ol>`,
      foot: "단계를 누르면 그 단계로 갑니다. 한 단계가 끝나면 소리로 알리고 다음 단계로 넘어갑니다.",
      css: `
main { grid-template-rows: 1fr auto; max-width: none; }
.sea { position: relative; overflow: hidden; display: grid; align-content: center; justify-items: center; gap: 10px; min-height: 420px; text-align: center; }
.sea > * { position: relative; }
.sea #water { position: absolute; inset: auto 0 0; height: 100%; background: color-mix(in srgb, var(--site) 17%, var(--paper)); transition: height .4s linear; }
.step { font-size: clamp(24px, 3.4vw, 40px); color: var(--ink); }
.clock { font-size: clamp(88px, 21vw, 260px); line-height: 1; font-variant-numeric: tabular-nums; letter-spacing: -.03em; color: var(--ink); }
.todo { margin-bottom: 16px; font-size: clamp(18px, 2.2vw, 26px); color: var(--ink); }
.sea[data-near=true] .clock { color: var(--site); }
.track { display: flex; gap: 6px; }
.track button { position: relative; overflow: hidden; width: 100%; min-height: 72px; padding: 10px 12px; border: 0; border-radius: min(var(--round), 14px); text-align: left; line-height: 1.35; }
.track li { min-width: 0; } .track b { display: block; }
.track [data-state=done] { opacity: .45; } .track [data-state=now] { outline: 4px solid var(--ink); outline-offset: 2px; }
@media (max-width: 720px) { .track { display: grid; } .track button { min-height: 48px; } .track b { display: inline; margin-right: 8px; } }`,
      script: `
const steps = rowsOf("steps").map(([name, minutes, todo]) => ({ name, todo, length: Math.max(0.1, Number(minutes) || 5) * 60 }));
let at = 0, left = steps[0].length, total = left, end = 0, timer = 0;
const two = (n) => String(n).padStart(2, "0");
const paint = () => {
  const seconds = Math.ceil(left);
  $("#name").textContent = steps[at].name;
  $("#todo").textContent = steps[at].todo || "";
  $("#clock").textContent = two(Math.floor(seconds / 60)) + ":" + two(seconds % 60);
  $("#water").style.height = (left / total) * 100 + "%";
  $(".sea").dataset.near = !!timer && left <= 30;
  $("#go").textContent = timer ? "멈추기" : left < total ? "이어 하기" : "시작";
  $("#skip").disabled = at === steps.length - 1;
  $$("#track button").forEach((button, i) => { button.dataset.state = i < at ? "done" : i === at ? "now" : "next"; });
};
const stop = () => { clearInterval(timer); timer = 0; };
const run = () => { stop(); end = Date.now() + left * 1000; timer = setInterval(tick, 200); };
const goto = (next, keep) => { stop(); at = next; total = left = steps[at].length; if (keep) run(); paint(); };
const tick = () => {
  left = Math.max(0, (end - Date.now()) / 1000);
  if (left) return paint();
  if (at < steps.length - 1) { ring(660, 880); return goto(at + 1, true); }
  stop();
  ring(880, 660, 880, 1100);
  paint();
  $("#todo").textContent = "모두 마쳤어요. 수고했습니다!";
};
$("#go").onclick = () => { if (timer) { tick(); stop(); } else { if (!left) goto(0); run(); } paint(); };
$("#more").onclick = () => { left += 60; total = Math.max(total, left); if (timer) run(); paint(); };
$("#skip").onclick = () => goto(at + 1, !!timer);
$("#zero").onclick = () => goto(0);
$("#track").append(...steps.map((step, i) => {
  const item = make("li"), button = make("button", tone(i).trim());
  item.style.flex = Math.max(step.length, 180) + " 1 0";
  button.append(make("b", "", step.name), make("span", "small", Math.round(step.length / 6) / 10 + "분"));
  button.onclick = () => goto(i, !!timer);
  item.append(button);
  return item;
}));
$("#whole").textContent = "모두 " + Math.round(steps.reduce((sum, step) => sum + step.length, 0) / 60) + "분";
paint();`,
    }),
  },
  {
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
  },
  {
    // 짜임: 모둠마다 책상 하나. 이름표를 눌러 옮긴다
    id: "app-teams",
    mode: "site",
    app: true,
    group: "run",
    make: () => ({
      name: "모둠 짜기",
      data: [
        NAMES,
        {
          id: "roles",
          title: "모둠에서 맡는 일 (이름 차례대로 붙습니다)",
          head: ["맡는 일"],
          rows: [["이끔이"], ["기록이"], ["나눔이"], ["지킴이"]],
        },
      ],
      html: `<section class="row bar">
<div class="row">
<button class="chip" id="less" aria-label="모둠 줄이기">−</button>
<strong class="title" id="many"></strong>
<button class="chip" id="plus" aria-label="모둠 늘리기">+</button>
</div>
<button class="btn" id="mix">섞어서 나누기</button>
<label class="row small"><input type="checkbox" id="role" checked> 맡는 일 보이기</label>
<span class="dim small" id="tip" aria-live="polite"></span>
</section>
<section class="desks" id="desks"></section>`,
      foot: PRIVATE + " 늘 쓰는 이름은 글을 고쳐 넣어 두세요.",
      css: `
main { align-content: start; }
.bar { justify-content: center; } .bar strong { min-width: 5em; font-size: 24px; text-align: center; }
.bar .chip { width: 46px; padding: 0; font-size: 22px; }
.desks { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 18px; }
.desk { display: grid; align-content: start; gap: 8px; padding: 0 0 16px; overflow: hidden; cursor: pointer; }
.desk h2 { display: flex; justify-content: space-between; padding: 11px 18px; font-size: 22px; } .desk h2 small { font: 700 16px/1.8 var(--text); }
.who { display: flex; align-items: center; justify-content: space-between; margin: 0 12px; min-height: 46px; padding: 6px 14px; border: 2px solid transparent; border-radius: min(var(--round), 12px); background: var(--soft); color: var(--ink); font-weight: 700; }
.who small { color: var(--dim); font-weight: 400; font-size: 14px; }
.who[aria-pressed=true] { border-color: var(--site); outline: 3px solid var(--site); }
input[type=checkbox] { width: 20px; height: 20px; accent-color: var(--site); }`,
      script: `
const names = namesOf("names"), roles = rowsOf("roles").map(([role]) => role);
let count = Math.max(2, Math.round(names.length / 4)), teams = [], held = "";
const deal = (list) => { teams = Array.from({ length: count }, () => []); list.forEach((name, i) => teams[i % count].push(name)); held = ""; draw(); };
const move = (to) => {
  if (!held) return;
  teams = teams.map((team) => team.filter((name) => name !== held));
  teams[to].push(held);
  held = "";
  draw();
};
const draw = () => {
  $("#many").textContent = count + "모둠";
  $("#tip").textContent = held ? held + ": 옮길 모둠을 누르세요" : "이름을 누르면 다른 모둠으로 옮길 수 있어요";
  $("#desks").replaceChildren(...teams.map((team, i) => {
    const desk = make("div", "tile desk"), head = make("h2", tone(i).trim(), i + 1 + "모둠");
    head.append(make("small", "", team.length + "명"));
    desk.append(head, ...team.map((name, n) => {
      const button = make("button", "who", name);
      button.setAttribute("aria-pressed", held === name);
      if ($("#role").checked && roles.length) button.append(make("small", "", roles[n] || "함께"));
      button.onclick = (event) => { if (held && held !== name) return; event.stopPropagation(); held = held === name ? "" : name; draw(); };
      return button;
    }));
    desk.onclick = () => move(i);
    return desk;
  }));
};
$("#less").onclick = () => { count = Math.max(2, count - 1); deal(teams.flat()); };
$("#plus").onclick = () => { count = Math.min(names.length, 12, count + 1); deal(teams.flat()); };
$("#mix").onclick = () => { deal(mix(names)); ring(520, 780); };
$("#role").onchange = draw;
deal(names);`,
    }),
  },
  {
    // 짜임: 화면 폭을 다 쓰는 막대. 이야기 앞과 뒤 두 번 물어 견준다
    id: "app-vote",
    mode: "site",
    app: true,
    group: "run",
    make: () => ({
      name: "손들어 의견 모으기",
      side: `<span class="dim" id="sum"></span>`,
      data: [
        { id: "ask", title: "묻는 말", head: ["묻는 말"], rows: [["급식에서 남는 음식을 줄이려면 무엇부터 해야 할까?"]] },
        { id: "picks", title: "고를 것", head: ["고를 것"], rows: [["먹을 만큼 스스로 덜기"], ["차림표를 함께 정하기"], ["남긴 양을 날마다 알리기"], ["작은 접시로 바꾸기"]] },
      ],
      html: `<section class="stack mid">
<h2 class="ask" id="question"></h2>
<div class="row mid" role="group" aria-label="언제 물었나">
<button class="chip" data-round="0">이야기 전</button>
<button class="chip" data-round="1">이야기 뒤</button>
<button class="chip" id="hide">결과 가리기</button>
<button class="chip" id="zero">비우기</button>
</div>
</section>
<section class="bars" id="bars"></section>`,
      foot: "막대를 누를 때마다 한 명씩 늘고, −를 누르면 줄어듭니다. 점선은 이야기 전의 결과입니다.",
      css: `
main { grid-template-rows: auto 1fr; }
.ask { max-width: 24em; margin: 0 auto; font-size: clamp(26px, 4vw, 48px); }
.bars { display: grid; grid-auto-rows: minmax(88px, 1fr); gap: 14px; }
.line { display: grid; grid-template-columns: 1fr 52px; gap: 8px; }
.vote { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 10px clamp(14px, 2.4vw, 28px); border: var(--edge); border-radius: min(var(--round), 20px); background: var(--paper); color: var(--ink); text-align: left; }
.vote > * { position: relative; }
.vote i { position: absolute; inset: 0 auto 0 0; transition: width .35s; }
.vote u { position: absolute; inset: 0 auto 0 0; border-right: 4px dashed var(--ink); }
.vote b { padding: 5px 14px; border-radius: min(var(--round), 10px); background: var(--paper); font: var(--weight) clamp(19px, 2.4vw, 28px)/1.35 var(--title); }
.vote strong { flex: none; padding: 5px 14px; border-radius: min(var(--round), 10px); background: var(--paper); font: var(--weight) clamp(22px, 3vw, 36px)/1.2 var(--title); font-variant-numeric: tabular-nums; }
.line .chip { height: 100%; padding: 0; font-size: 24px; }`,
      script: `
const picks = rowsOf("picks").map(([text]) => text);
const votes = [picks.map(() => 0), picks.map(() => 0)];
let round = 0, hidden = false;
const sum = (list) => list.reduce((all, n) => all + n, 0);
$("#question").textContent = (rowsOf("ask")[0] || [""])[0];
const lines = picks.map((text, i) => {
  const line = make("div", "line"), vote = make("button", "vote"), minus = make("button", "chip", "−");
  minus.setAttribute("aria-label", text + " 한 명 빼기");
  vote.append(make("i", tone(i).trim()), make("u"), make("b", "", text), make("strong"));
  vote.onclick = () => { votes[round][i] += 1; draw(); };
  minus.onclick = () => { votes[round][i] = Math.max(0, votes[round][i] - 1); draw(); };
  line.append(vote, minus);
  return line;
});
const draw = () => {
  const now = votes[round], all = sum(now), before = sum(votes[0]);
  lines.forEach((line, i) => {
    const part = all ? now[i] / all : 0;
    line.querySelector("i").style.width = hidden ? 0 : part * 100 + "%";
    line.querySelector("u").hidden = hidden || !round || !before;
    line.querySelector("u").style.width = (before ? votes[0][i] / before : 0) * 100 + "%";
    line.querySelector("strong").textContent = hidden ? "?" : now[i] + "명" + (all ? " · " + Math.round(part * 100) + "%" : "");
  });
  $("#sum").textContent = "모두 " + all + "명";
  $$("[data-round]").forEach((button) => button.setAttribute("aria-pressed", Number(button.dataset.round) === round));
  $("#hide").setAttribute("aria-pressed", hidden);
};
$$("[data-round]").forEach((button) => { button.onclick = () => { round = Number(button.dataset.round); draw(); }; });
$("#hide").onclick = () => { hidden = !hidden; draw(); };
$("#zero").onclick = () => { votes[round].fill(0); draw(); };
$("#bars").append(...lines);
draw();`,
    }),
  },
  {
    // 짜임: 모둠마다 기둥 하나가 목표 줄까지 자란다
    id: "app-score",
    mode: "site",
    app: true,
    group: "run",
    make: () => ({
      name: "모둠 점수판",
      side: `<span class="row"><button class="chip" id="undo">되돌리기</button><button class="chip" id="zero">새로 시작</button></span>`,
      data: [
        { id: "teams", title: "모둠 이름", head: ["모둠"], rows: [["소나무"], ["은행나무"], ["단풍나무"], ["느티나무"], ["벚나무"]] },
        { id: "goal", title: "목표 점수", head: ["점수"], rows: [["20"]] },
      ],
      html: `<section class="race" id="race"></section>`,
      foot: "기둥 아래의 단추로 점수를 줍니다. 목표에 먼저 닿은 모둠에 별이 붙습니다.",
      css: `
.race { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: clamp(8px, 1.6vw, 22px); min-height: 480px; }
.team { display: grid; grid-template-rows: auto 1fr auto; gap: 10px; min-width: 0; text-align: center; }
.team h2 { font-size: clamp(16px, 2vw, 26px); }
.pole { position: relative; overflow: hidden; border: var(--edge); border-radius: min(var(--round), 20px); background: var(--paper); }
.pole i { position: absolute; inset: auto 0 0; min-height: 0; transition: height .45s cubic-bezier(.3, 1.5, .5, 1); }
.pole strong { position: absolute; left: 50%; bottom: 16px; translate: -50%; min-width: 1.9em; padding: 2px 10px; border-radius: min(var(--round), 12px); background: var(--paper); color: var(--ink); font: var(--weight) clamp(30px, 5vw, 68px)/1.2 var(--title); }
.pole span { position: absolute; top: 14px; left: 50%; translate: -50%; width: clamp(34px, 5vw, 62px); aspect-ratio: 1; background: var(--ink); clip-path: polygon(50% 0, 62% 35%, 98% 35%, 69% 57%, 80% 92%, 50% 70%, 20% 92%, 31% 57%, 2% 35%, 38% 35%); }
.give { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; } .give .chip { padding: 4px 0; }
@media (max-width: 720px) {
  .race { grid-auto-flow: row; min-height: 0; } .team { grid-template-columns: 5.4em 1fr; grid-template-rows: auto auto; align-items: center; } .pole { height: 62px; } .pole strong { bottom: 7px; } .pole span { top: 12px; left: auto; right: 4px; } .give { grid-column: 1 / -1; }
}`,
      script: `
const names = rowsOf("teams").map(([name]) => name), goal = Math.max(1, Number((rowsOf("goal")[0] || [20])[0]) || 20);
let scores = names.map(() => 0), past = [];
const poles = names.map((name, i) => {
  const team = make("div", "team"), pole = make("div", "pole"), give = make("div", "give");
  pole.append(make("i", tone(i).trim()), make("strong", "", "0"), make("span"));
  give.append(...[-1, 1, 5].map((n) => {
    const button = make("button", "chip", n < 0 ? "−1" : "+" + n);
    button.setAttribute("aria-label", name + " " + (n < 0 ? "1점 빼기" : n + "점 주기"));
    button.onclick = () => { past.push([...scores]); scores[i] = Math.max(0, scores[i] + n); if (scores[i] >= goal && past.at(-1)[i] < goal) ring(660, 880, 1100); draw(); };
    return button;
  }));
  team.append(make("h2", "", name), pole, give);
  return team;
});
const draw = () => {
  poles.forEach((team, i) => {
    team.querySelector("i").style.height = Math.min(100, (scores[i] / goal) * 100) + "%";
    team.querySelector("strong").textContent = scores[i];
    team.querySelector("span").hidden = scores[i] < goal;
  });
  $("#undo").disabled = !past.length;
};
$("#undo").onclick = () => { scores = past.pop() || scores; draw(); };
$("#zero").onclick = () => { past.push([...scores]); scores = names.map(() => 0); draw(); };
$("#race").append(...poles);
draw();`,
    }),
  },
];
