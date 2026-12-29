import type { TAppSample } from "../../types";

export const score: TAppSample = {
  // 짜임: 모둠마다 기둥 하나가 목표 줄까지 자란다
  id: "app-score",
  mode: "site",
  app: true,
  group: "run",
  make: () => ({
    name: "모둠 점수판",
    side: `<span class="row"><button class="chip" id="undo">되돌리기</button>
<button class="chip" id="zero">새로 시작</button>
</span>`,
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
};
