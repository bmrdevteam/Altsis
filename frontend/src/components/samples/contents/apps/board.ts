import type { TAppSample } from "../../types";

export const board: TAppSample = {
  // 짜임: 갈래 × 점수의 큰 판, 문제는 화면을 덮고 열린다
  id: "app-board",
  mode: "site",
  app: true,
  group: "play",
  make: () => ({
    name: "모둠 대항 퀴즈판",
    data: [
      { id: "teams", title: "모둠", head: ["모둠"], rows: [["해모둠"], ["달모둠"], ["별모둠"], ["땅모둠"]] },
      {
        id: "board",
        title: "문제",
        head: ["갈래", "점수", "문제", "답"],
        rows: [
          ["우리말", "100", "「며칠」과 「몇일」 가운데 맞는 말은?", "며칠"],
          ["우리말", "200", "해가 질 무렵 붉게 물드는 하늘을 이르는 말은?", "노을"],
          ["우리말", "300", "아주 짧은 동안을 뜻하는 말로, 「눈 깜짝할 ○○」는?", "사이"],
          ["우리말", "400", "한글의 처음 이름은?", "훈민정음"],
          ["역사", "100", "거북선을 이끌고 임진왜란에서 싸운 장군은?", "이순신"],
          ["역사", "200", "고구려의 옛 땅에 대조영이 세운 나라는?", "발해"],
          ["역사", "300", "3·1 운동이 일어난 해는?", "1919년"],
          ["역사", "400", "김정호가 1861년에 펴낸 우리나라 지도는?", "대동여지도"],
          ["자연", "100", "물 분자를 나타내는 화학식은?", "H₂O"],
          ["자연", "200", "번데기를 거쳐 어른벌레가 되는 것을 무엇이라 할까?", "완전 탈바꿈(완전변태)"],
          ["자연", "300", "지구에서 달까지는 약 몇 만 km일까?", "약 38만 km"],
          ["자연", "400", "식물의 잎에서 물이 수증기로 나가는 구멍은?", "기공"],
          ["수학", "100", "가장 작은 소수(素數)는?", "2"],
          ["수학", "200", "삼각형 세 각의 합은?", "180도"],
          ["수학", "300", "1부터 10까지 모두 더하면?", "55"],
          ["수학", "400", "정육면체의 모서리는 모두 몇 개?", "12개"],
        ],
      },
    ],
    html: `<section class="board" id="board"></section>
<section class="teams" id="teams"></section>
<section class="open" id="open" role="dialog" aria-modal="true" aria-labelledby="ask" hidden>
<p class="title" id="tag"></p>
<h2 id="ask"></h2>
<p class="title answer" id="answer" aria-live="polite"></p>
<div class="row mid" id="give"></div>
<button class="btn sub" id="close">판으로 돌아가기</button>
</section>`,
    foot: "칸을 눌러 문제를 열고, 답을 본 뒤 맞힌 모둠을 누르면 점수가 들어갑니다.",
    css: `
main { grid-template-rows: 1fr auto; max-width: none; }
.board { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 10px; }
.board h2 { display: grid; place-items: center; min-height: 64px; font-size: clamp(17px, 2.4vw, 32px); }
.cell { min-height: 78px; padding: 4px; border: 0; border-radius: min(var(--round), 16px); font: var(--weight) clamp(24px, 4vw, 54px)/1 var(--title); }
.cell:disabled { opacity: .16; }
.teams { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; }
.team { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 10px; padding: 12px 18px; } .team b { font-family: var(--title); } .team strong { font: var(--weight) 30px/1.2 var(--title); color: var(--site); }
.open { position: fixed; inset: 0; z-index: 5; display: grid; align-content: center; justify-items: center; gap: 26px; padding: 28px; overflow: auto; text-align: center; }
.open h2 { max-width: 17em; font-size: clamp(30px, 5.6vw, 76px); } .open #tag { font-size: 24px; } .answer { min-height: 1.4em; font-size: clamp(28px, 4.4vw, 58px); text-decoration: underline; text-underline-offset: .2em; }
@media (max-width: 720px) { .board { gap: 6px; } .cell { min-height: 60px; } .team { padding: 8px 12px; } .team strong { font-size: 24px; } }`,
    script: `
const rows = rowsOf("board"), kinds = [...new Set(rows.map(([kind]) => kind))];
const teams = rowsOf("teams").map(([name]) => ({ name, score: 0 }));
const deep = kinds.reduce((most, kind) => Math.max(most, rows.filter((row) => row[0] === kind).length), 0);
let from = null;
$("#board").style.gridTemplateRows = "auto repeat(" + deep + ", 1fr)";
const paint = () => $("#teams").replaceChildren(...teams.map(({ name, score }) => { const box = make("div", "tile team"); box.append(make("b", "", name), make("strong", "", score)); return box; }));
const close = () => { $("#open").hidden = true; from?.focus(); };
const open = ([kind, points, ask, answer], cell, color) => {
  from = cell;
  $("#open").className = "open" + color;
  $("#open").hidden = false;
  $("#tag").textContent = kind + " " + points + "점";
  $("#ask").textContent = ask;
  $("#answer").textContent = "";
  const look = make("button", "btn", "답 보기");
  look.onclick = () => {
    $("#answer").textContent = answer;
    cell.disabled = true;
    ring(660, 880);
    $("#give").replaceChildren(...teams.map((team) => { const button = make("button", "chip", team.name + " +" + points); button.onclick = () => { team.score += Number(points) || 0; paint(); close(); }; return button; }));
  };
  $("#give").replaceChildren(look);
  look.focus();
};
$("#board").append(...kinds.flatMap((kind, i) => [
  make("h2", "", kind),
  ...Array.from({ length: deep }, (_, n) => {
    const row = rows.filter((one) => one[0] === kind)[n];
    if (!row) return make("span");
    const cell = make("button", "cell" + tone(i), row[1]);
    cell.setAttribute("aria-label", kind + " " + row[1] + "점 문제");
    cell.onclick = () => open(row, cell, tone(i));
    return cell;
  }),
]));
$("#close").onclick = close;
addEventListener("keydown", ({ key }) => { if (key === "Escape" && !$("#open").hidden) close(); });
paint();`,
  }),
};
