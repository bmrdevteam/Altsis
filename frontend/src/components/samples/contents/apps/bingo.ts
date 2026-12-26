import type { TAppSample } from "../../types";

export const bingo: TAppSample = {
  // 짜임: 가운데 빙고판, 옆에 부르는 낱말
  id: "app-bingo",
  mode: "site",
  app: true,
  group: "play",
  make: () => ({
    name: "낱말 빙고",
    side: `<span class="row" role="group" aria-label="판 크기"><button class="chip" data-size="3">3×3</button>
<button class="chip" data-size="4">4×4</button>
<button class="chip" data-size="5">5×5</button>
</span>`,
    data: [
      {
        id: "words",
        title: "낱말과 뜻 (25개보다 많이 적어도 됩니다)",
        head: ["낱말", "뜻풀이 (부를 때 읽습니다)"],
        rows: [
          ["증발", "액체가 겉면에서 기체로 바뀜"], ["응결", "기체가 액체로 바뀜"], ["밀도", "부피에 대한 질량의 비율"], ["중력", "지구가 물체를 당기는 힘"], ["마찰력", "맞닿은 면에서 움직임을 막는 힘"],
          ["세포", "생물을 이루는 기본 단위"], ["광합성", "빛으로 양분을 만드는 일"], ["뿌리", "물과 무기 양분을 빨아들이는 곳"], ["곤충", "다리가 여섯인 동물 무리"], ["화석", "옛 생물의 흔적이 남은 돌"],
          ["화산", "마그마가 솟아 나온 산"], ["지진", "땅이 흔들리는 일"], ["지층", "쌓여서 굳은 땅의 켜"], ["자전", "지구가 스스로 도는 일"], ["공전", "지구가 태양 둘레를 도는 일"],
          ["행성", "별의 둘레를 도는 큰 천체"], ["위성", "행성의 둘레를 도는 천체"], ["전류", "전기가 흐르는 것"], ["자석", "쇠붙이를 끌어당기는 물체"], ["렌즈", "빛을 모으거나 퍼뜨리는 유리"],
          ["산성", "푸른 리트머스를 붉게 바꾸는 성질"], ["용액", "녹아서 고르게 섞인 액체"], ["기압", "공기가 누르는 힘"], ["습도", "공기에 든 수증기의 정도"], ["먹이 사슬", "먹고 먹히는 관계의 이어짐"],
        ],
      },
    ],
    html: `<section class="grid" id="grid"></section>
<section class="tile stack call">
<p class="dim" id="turn">아직 부르지 않았어요</p>
<p class="title word" id="word" aria-live="polite">빙고!</p>
<p class="mean" id="mean">「낱말 부르기」를 누르면 뜻풀이가 먼저 나옵니다.</p>
<div class="row">
<button class="btn" id="call">낱말 부르기</button>
<button class="btn sub" id="fresh">새 판</button>
</div>
<p class="title lines" id="lines"></p>
<ul class="row small" id="said"></ul>
</section>`,
    foot: "부른 낱말을 판에서 눌러 표시합니다. 가로·세로·대각선 한 줄이면 빙고입니다.",
    css: `
main { grid-template-columns: minmax(0, 1.5fr) minmax(280px, 1fr); align-items: center; }
.grid { display: grid; gap: 8px; width: min(100%, 80vh); margin: auto; aspect-ratio: 1; }
.cell { min-width: 0; padding: 4px; border: var(--edge); border-radius: min(var(--round), 14px); background: var(--paper); color: var(--ink); font: var(--weight) clamp(14px, 2.1vw, 27px)/1.2 var(--title); transition: scale .15s; }
.cell[aria-pressed=true] { background: var(--c2); color: var(--t2); scale: .96; } .cell[data-line=true] { background: var(--c1); color: var(--t1); }
.word { font-size: clamp(38px, 5vw, 66px); } .mean { min-height: 3.2em; font-size: 20px; } .lines { font-size: 26px; color: var(--site); }
#said li { padding: 3px 11px; border-radius: 99px; background: var(--soft); }
@media (max-width: 800px) { main { grid-template-columns: 1fr; } .grid { gap: 5px; } }`,
    script: `
const words = rowsOf("words");
let size = words.length >= 25 ? 5 : words.length >= 16 ? 4 : 3, bag = [], waiting = null, lines = 0;
const paint = () => {
  const cells = $$(".cell"), on = cells.map((cell) => cell.getAttribute("aria-pressed") === "true");
  const span = [...Array(size).keys()];
  const all = [...span.map((r) => span.map((c) => r * size + c)), ...span.map((c) => span.map((r) => r * size + c)), span.map((i) => i * size + i), span.map((i) => i * size + size - 1 - i)];
  const full = all.filter((line) => line.every((i) => on[i]));
  cells.forEach((cell, i) => { cell.dataset.line = full.some((line) => line.includes(i)); });
  if (full.length > lines) ring(660, 880, 1100);
  lines = full.length;
  $("#lines").textContent = lines ? lines + "줄 빙고!" : "";
};
const fresh = () => {
  lines = 0;
  $("#grid").style.gridTemplateColumns = "repeat(" + size + ", minmax(0, 1fr))";
  $("#grid").style.gridTemplateRows = "repeat(" + size + ", minmax(0, 1fr))";
  const chosen = mix(words).slice(0, size * size);
  // 부르는 낱말은 판에 있는 것만 나온다
  bag = mix(chosen);
  waiting = null;
  $("#said").replaceChildren();
  $("#call").disabled = false;
  $("#call").textContent = "낱말 부르기";
  $("#turn").textContent = "아직 부르지 않았어요";
  $("#word").textContent = "빙고!";
  $("#mean").textContent = "「낱말 부르기」를 누르면 뜻풀이가 먼저 나옵니다.";
  $("#grid").replaceChildren(...chosen.map(([word]) => {
    const cell = make("button", "cell", word);
    cell.setAttribute("aria-pressed", false);
    cell.onclick = () => { cell.setAttribute("aria-pressed", cell.getAttribute("aria-pressed") !== "true"); paint(); };
    return cell;
  }));
  $$("[data-size]").forEach((button) => { const wide = Number(button.dataset.size); button.setAttribute("aria-pressed", wide === size); button.disabled = words.length < wide * wide; });
  paint();
};
$("#call").onclick = () => {
  if (waiting) {
    $("#word").textContent = waiting[0];
    $("#said").append(make("li", "", waiting[0]));
    waiting = null;
    $("#call").disabled = !bag.length;
    $("#call").textContent = bag.length ? "다음 낱말" : "모두 불렀어요";
    return;
  }
  waiting = bag.pop();
  $("#turn").textContent = $$("#said li").length + 1 + "번째 낱말";
  $("#word").textContent = "무엇일까요?";
  $("#mean").textContent = waiting[1] || "";
  $("#call").textContent = "낱말 보기";
};
$("#fresh").onclick = fresh;
$$("[data-size]").forEach((button) => { button.onclick = () => { size = Number(button.dataset.size); fresh(); }; });
fresh();`,
  }),
};
