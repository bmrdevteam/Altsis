import type { TAppSample } from "../../types";
import { NAMES, PRIVATE } from "./names";

export const teams: TAppSample = {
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
};
