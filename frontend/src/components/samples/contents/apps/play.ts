/** 웹앱: 퀴즈와 놀이 */
import type { TAppSample } from "../../types";

export const PLAY_APPS: TAppSample[] = [
  {
    // 짜임: 화면을 반으로 나눠 위(왼쪽)에 묻고 아래(오른쪽)에 큰 답 넷
    id: "app-quiz",
    mode: "site",
    app: true,
    group: "play",
    make: () => ({
      name: "네 갈래 퀴즈",
      side: `<ol class="dots" id="dots" aria-label="푼 문제"></ol>`,
      data: [
        {
          id: "quiz",
          title: "문제 (맞는 답을 첫째 칸에 적습니다. 화면에서는 섞여 나옵니다)",
          head: ["문제", "맞는 답", "다른 답", "다른 답", "다른 답", "까닭"],
          rows: [
            ["식물이 빛을 받아 양분을 만드는 일은?", "광합성", "호흡", "증산", "발아", "잎의 엽록체에서 물과 이산화 탄소로 양분을 만듭니다."],
            ["물이 겉면에서 수증기로 바뀌는 것은?", "증발", "응결", "응고", "융해", "젖은 빨래가 마르는 것도 증발입니다."],
            ["지구에서 가장 넓은 바다는?", "태평양", "대서양", "인도양", "북극해", "태평양은 지구 겉면의 약 3분의 1을 덮습니다."],
            ["소리가 지나갈 수 없는 곳은?", "진공", "물속", "철", "공기", "소리는 떨림을 전해 줄 물질이 있어야 합니다."],
            ["태양계에서 가장 큰 행성은?", "목성", "토성", "지구", "해왕성", "목성의 지름은 지구의 약 11배입니다."],
          ],
        },
      ],
      html: `<section class="ask c1" id="ask">
<p id="no"></p>
<h2 id="question"></h2>
<p id="why" aria-live="polite"></p>
<button class="btn sub" id="next" hidden>다음 문제</button>
</section>
<section class="picks" id="picks"></section>
<section class="tile stack" id="end" hidden>
<h2 class="score" id="score"></h2>
<ol class="stack" id="review"></ol>
<button class="btn" id="again">다시 풀기</button>
</section>`,
      foot: "숫자 단추 1~4로도 고를 수 있습니다. 점수는 남지 않습니다.",
      css: `
main { grid-template-columns: 1fr 1fr; max-width: none; }
.ask { display: grid; align-content: center; justify-items: start; gap: 18px; min-height: 420px; padding: clamp(24px, 5vw, 80px); border: var(--edge); border-radius: min(var(--round), 30px); }
.ask h2 { font-size: clamp(30px, 4.4vw, 62px); } .ask #why { min-height: 3.2em; font-size: 20px; }
.picks { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.pick { display: grid; align-content: space-between; min-height: 150px; padding: 20px; border: 0; border-radius: min(var(--round), 24px); font: var(--weight) clamp(22px, 2.6vw, 38px)/1.25 var(--title); text-align: left; transition: opacity .2s; }
.pick::before { content: ""; width: 34px; height: 34px; background: currentColor; }
.pick:nth-child(1)::before { border-radius: 50%; } .pick:nth-child(2)::before { clip-path: polygon(50% 0, 100% 100%, 0 100%); } .pick:nth-child(4)::before { clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%); }
.pick[data-state=off] { opacity: .28; } .pick[data-state=wrong] { opacity: .6; text-decoration: line-through; } .pick[data-state=right] { outline: 6px solid var(--ink); outline-offset: 3px; }
.dots { display: flex; gap: 7px; } .dots li { width: 16px; height: 16px; border: 3px solid currentColor; border-radius: 50%; } .dots [data-state=right] { background: currentColor; } .dots [data-state=wrong] { opacity: .4; }
#end { grid-column: 1 / -1; width: min(100%, 760px); margin: auto; } .score { font-size: clamp(34px, 6vw, 64px); }
#review li { padding: 12px 16px; border-radius: min(var(--round), 12px); background: var(--soft); } #review b { display: block; }
@media (max-width: 800px) { main { grid-template-columns: 1fr; } .ask { min-height: 260px; } .pick { min-height: 112px; padding: 14px; } .pick::before { width: 24px; height: 24px; } }`,
      script: `
const quiz = rowsOf("quiz").map(([ask, right, ...rest]) => ({ ask, right, why: rest.pop() || "", others: rest.filter(Boolean) }));
let at = 0, given = [], done = false;
const show = () => {
  const { ask, right, others } = quiz[at];
  done = false;
  $("#no").textContent = at + 1 + " / " + quiz.length;
  $("#question").textContent = ask;
  $("#why").textContent = "";
  $("#next").hidden = true;
  $("#ask").className = "ask" + tone(at);
  $("#picks").replaceChildren(...mix([right, ...others]).map((text, i) => {
    const button = make("button", "pick" + tone(i), text);
    button.onclick = () => choose(text);
    return button;
  }));
  $("#dots").replaceChildren(...quiz.map((_, i) => { const dot = make("li"); if (i < given.length) dot.dataset.state = given[i] === quiz[i].right ? "right" : "wrong"; return dot; }));
};
const choose = (text) => {
  if (done) return;
  done = true;
  const { right, why } = quiz[at];
  given.push(text);
  $$(".pick").forEach((button) => { const name = button.textContent; button.dataset.state = name === right ? "right" : name === text ? "wrong" : "off"; });
  $$("#dots li")[at].dataset.state = text === right ? "right" : "wrong";
  text === right ? ring(660, 880) : ring(220);
  $("#why").textContent = (text === right ? "맞았어요! " : "아쉬워요. 답은 「" + right + "」입니다. ") + why;
  $("#next").textContent = at + 1 < quiz.length ? "다음 문제" : "결과 보기";
  $("#next").hidden = false;
  $("#next").focus();
};
const stage = (end) => { $("#ask").hidden = $("#picks").hidden = end; $("#end").hidden = !end; };
$("#next").onclick = () => {
  at += 1;
  if (at < quiz.length) return show();
  stage(true);
  const wrong = quiz.filter(({ right }, i) => given[i] !== right);
  $("#score").textContent = quiz.length + "문제 가운데 " + (quiz.length - wrong.length) + "개 맞혔어요";
  $("#review").replaceChildren(...(wrong.length ? wrong.map(({ ask, right, why }) => { const item = make("li", "", ask); item.prepend(make("b", "", right)); item.append(make("p", "dim small", why)); return item; }) : [make("li", "", "모두 맞혔어요. 이제 문제를 직접 만들어 볼까요?")]));
};
$("#again").onclick = () => { at = 0; given = []; stage(false); show(); };
addEventListener("keydown", ({ key }) => { const button = $$(".pick")[Number(key) - 1]; if (button && !$("#picks").hidden) button.click(); });
show();`,
    }),
  },
  {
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
  },
  {
    // 짜임: 가운데 빙고판, 옆에 부르는 낱말
    id: "app-bingo",
    mode: "site",
    app: true,
    group: "play",
    make: () => ({
      name: "낱말 빙고",
      side: `<span class="row" role="group" aria-label="판 크기"><button class="chip" data-size="3">3×3</button><button class="chip" data-size="4">4×4</button><button class="chip" data-size="5">5×5</button></span>`,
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
  },
  {
    // 짜임: 가운데 카드판을 두 편이 마주 본다
    id: "app-memory",
    mode: "site",
    app: true,
    group: "play",
    make: () => ({
      name: "짝 맞추기",
      side: `<button class="chip" id="fresh">다시 섞기</button>`,
      data: [
        {
          id: "pairs",
          title: "짝 (8쌍이 알맞습니다)",
          head: ["한쪽", "다른 쪽"],
          rows: [["1/2", "0.5"], ["1/4", "0.25"], ["3/4", "0.75"], ["1/5", "0.2"], ["2/5", "0.4"], ["1/10", "0.1"], ["3/10", "0.3"], ["4/5", "0.8"]],
        },
        { id: "sides", title: "두 편", head: ["이름"], rows: [["왼쪽 편"], ["오른쪽 편"]] },
      ],
      html: `<section class="side c1" data-side="0"></section>
<section class="cards" id="cards"></section>
<section class="side c2" data-side="1"></section>
<p class="title mid say" id="say" aria-live="polite"></p>`,
      foot: "두 장을 뒤집어 짝이 맞으면 한 번 더, 틀리면 다른 편 차례입니다.",
      css: `
main { grid-template-columns: minmax(110px, 190px) minmax(0, 1fr) minmax(110px, 190px); grid-template-rows: 1fr auto; max-width: none; }
.side { display: grid; align-content: center; justify-items: center; gap: 8px; padding: 16px 10px; border-radius: min(var(--round), 26px); text-align: center; opacity: .42; transition: opacity .2s; }
.side[data-on=true] { opacity: 1; } .side strong { font: var(--weight) clamp(48px, 9vw, 120px)/1 var(--title); } .side b { font: var(--weight) 22px var(--title); }
.cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: clamp(7px, 1.2vw, 16px); min-height: 430px; perspective: 1200px; }
.card { position: relative; min-height: 84px; padding: 0; border: 0; background: none; transform-style: preserve-3d; transition: transform .45s; }
.card[data-open=true] { transform: rotateY(180deg); }
.card span { position: absolute; inset: 0; display: grid; place-items: center; padding: 6px; border: var(--edge); border-radius: min(var(--round), 18px); backface-visibility: hidden; font: var(--weight) clamp(19px, 3vw, 40px)/1.15 var(--title); }
.card .back { background: var(--c4); color: var(--t4); } .card .back::before { content: ""; width: 38%; aspect-ratio: 1; border: 5px solid currentColor; border-radius: 50%; opacity: .55; }
.card .face { background: var(--paper); color: var(--ink); transform: rotateY(180deg); }
.card[data-won="0"] .face { background: var(--c1); color: var(--t1); } .card[data-won="1"] .face { background: var(--c2); color: var(--t2); }
.say { grid-column: 1 / -1; min-height: 1.4em; font-size: 24px; }
@media (max-width: 720px) { main { grid-template-columns: 1fr 1fr; grid-template-rows: auto 1fr auto; gap: 10px; } .side { padding: 8px; } .side strong { font-size: 38px; } .cards { grid-column: 1 / -1; grid-row: 2; min-height: 400px; } .side[data-side="0"] { grid-column: 1; grid-row: 1; } .side[data-side="1"] { grid-column: 2; grid-row: 1; } }`,
      script: `
const pairs = rowsOf("pairs"), sides = rowsOf("sides").map(([name]) => name);
let turn = 0, won = [0, 0], open = [], busy = false;
const boxes = $$(".side");
boxes.forEach((box, i) => box.append(make("b", "", sides[i] || i + 1 + "편"), make("strong", "", "0")));
const paint = (text) => {
  boxes.forEach((box, i) => { box.dataset.on = turn === i; box.querySelector("strong").textContent = won[i]; });
  $("#say").textContent = text || (sides[turn] || turn + 1 + "편") + " 차례예요";
};
const flip = (card) => {
  if (busy || card.dataset.open === "true") return;
  card.dataset.open = true;
  card.setAttribute("aria-label", card.word);
  open.push(card);
  if (open.length < 2) return;
  const [a, b] = open;
  open = [];
  if (a.pair === b.pair) {
    a.dataset.won = b.dataset.won = turn;
    won[turn] += 1;
    ring(660, 880);
    const over = won[0] + won[1] === pairs.length;
    return paint(over ? (won[0] === won[1] ? "비겼어요!" : sides[won[0] > won[1] ? 0 : 1] + "이 이겼어요!") : "맞았어요! 한 번 더 뒤집어요");
  }
  busy = true;
  setTimeout(() => { [a, b].forEach((one) => { one.dataset.open = false; one.setAttribute("aria-label", "뒤집힌 카드"); }); turn = 1 - turn; busy = false; paint(); }, 1100);
};
const fresh = () => {
  if (busy) return;
  turn = 0;
  won = [0, 0];
  open = [];
  $("#cards").replaceChildren(...mix(pairs.flatMap(([one, other], pair) => [[one, pair], [other, pair]])).map(([word, pair]) => {
    const card = make("button", "card", "", { word, pair });
    card.setAttribute("aria-label", "뒤집힌 카드");
    card.append(make("span", "back"), make("span", "face", word));
    card.onclick = () => flip(card);
    return card;
  }));
  paint();
};
$("#fresh").onclick = fresh;
fresh();`,
    }),
  },
  {
    // 짜임: 펼친 책. 왼쪽 장면 그림, 오른쪽 글과 갈림길
    id: "app-story",
    mode: "site",
    app: true,
    group: "play",
    make: () => ({
      name: "갈림길 이야기",
      side: `<span class="dim" id="found"></span>`,
      data: [
        {
          id: "story",
          title: "장면 (「가는 곳」이 비어 있으면 이야기의 끝입니다)",
          head: ["번호", "제목", "글", "고를 말 1", "가는 곳", "고를 말 2", "가는 곳"],
          rows: [
            ["1", "비 오는 하굣길", "비가 쏟아지는데 우산이 하나뿐이다. 현관 앞에서 아직 말을 나눠 본 적 없는 반 친구가 하늘만 올려다보고 있다.", "같이 쓰자고 말한다", "2", "모르는 척 지나간다", "3"],
            ["2", "우산 하나", "둘이 쓰니 어깨가 반씩 젖는다. 친구가 작은 소리로 말한다. 「나 사실 오늘이 이사 와서 첫날이야.」", "동네를 구경시켜 준다", "4", "집까지 바래다준다", "5"],
            ["3", "젖은 가방", "모퉁이를 돌다 뒤를 보니 친구가 가방을 머리에 이고 뛰어온다. 책이 다 젖을 것 같다.", "멈춰서 기다린다", "2", "그냥 걸어간다", "6"],
            ["4", "비밀 장소", "내가 좋아하는 다리 밑으로 간다. 빗소리가 북소리처럼 울린다. 친구가 휘파람을 분다.", "나도 따라 분다", "7", "가만히 듣는다", "8"],
            ["5", "초인종", "친구네 문 앞. 「잠깐만!」 하고 들어간 친구가 따뜻한 귤 두 개를 들고 나온다. 내일 같이 학교에 가기로 했다.", "", "", "", ""],
            ["6", "빈 의자", "이튿날 친구의 자리가 비어 있다. 감기에 걸렸다고 한다. 나는 우산을 하나 더 챙겨 두기로 한다.", "", "", "", ""],
            ["7", "두 사람의 노래", "음이 자꾸 틀려 둘 다 웃음이 터진다. 그날부터 비가 오면 우리는 다리 밑에서 만난다.", "", "", "", ""],
            ["8", "듣는 사람", "휘파람이 끝나자 친구가 말한다. 「끝까지 들어 준 사람은 네가 처음이야.」 비가 그쳐 있었다.", "", "", "", ""],
          ],
        },
      ],
      html: `<section class="book tile">
<div class="scene" id="scene" aria-hidden="true">
<i></i>
<i></i>
<i></i>
<b class="title" id="no"></b>
</div>
<div class="page">
<h2 id="name"></h2>
<p class="words" id="words" aria-live="polite"></p>
<div class="stack" id="ways"></div>
</div>
</section>
<ol class="row mid path" id="path" aria-label="지나온 길"></ol>`,
      foot: "지나온 길을 누르면 그 장면으로 돌아가 다른 길을 고를 수 있습니다.",
      css: `
main { align-content: center; }
.book { display: grid; grid-template-columns: 1fr 1.15fr; padding: 0; overflow: hidden; min-height: 500px; }
.scene { position: relative; overflow: hidden; min-height: 220px; background: var(--s1); transition: background .6s; }
.scene i { position: absolute; transition: all .8s cubic-bezier(.3, .9, .3, 1); }
.scene i:nth-child(1) { width: 34%; aspect-ratio: 1; left: var(--x); top: 14%; border-radius: 50%; background: var(--s2); }
.scene i:nth-child(2) { inset: auto -20% -12% -20%; height: var(--h); border-radius: 50% 50% 0 0; background: var(--s3); }
.scene i:nth-child(3) { inset: auto 24% -30% -34%; height: calc(var(--h) * 1.1); border-radius: 50% 50% 0 0; background: var(--s4); }
.scene b { position: absolute; right: 22px; top: 12px; font-size: 54px; color: var(--ts); }
.page { display: grid; align-content: center; gap: 22px; padding: clamp(22px, 4.4vw, 64px); }
.page h2 { font-size: clamp(27px, 3.6vw, 46px); } .words { font-size: clamp(18px, 1.7vw, 22px); line-height: 1.9; }
.way { display: flex; justify-content: space-between; gap: 14px; min-height: 58px; padding: 14px 22px; border: 2px solid var(--line); border-radius: min(var(--round), 16px); background: var(--soft); color: var(--ink); font-weight: 700; text-align: left; } .way::after { content: "→"; } .way:hover { border-color: var(--site); }
.path li:not(:last-child)::after { content: "·"; margin-left: 10px; } .path button { min-height: 44px; padding: 4px 6px; border: 0; background: none; font-weight: 700; text-decoration: underline; text-underline-offset: 5px; }
@media (max-width: 760px) { .book { grid-template-columns: 1fr; } }`,
      script: `
const pages = new Map(rowsOf("story").map(([no, name, words, ...rest]) => [no, { no, name, words, ways: [rest.slice(0, 2), rest.slice(2, 4)].filter(([say, to]) => say && to) }]));
const ends = [...pages.values()].filter(({ ways }) => !ways.length).length, found = new Set(), first = [...pages.keys()][0];
let path = [first];
const show = () => {
  const { no, name, words, ways } = pages.get(path.at(-1)) || pages.get(first);
  const turn = [...pages.keys()].indexOf(no), scene = $("#scene").style;
  [1, 2, 3, 4].forEach((n) => scene.setProperty("--s" + n, "var(--c" + (((turn + n - 1) % 4) + 1) + ")"));
  scene.setProperty("--ts", "var(--t" + ((turn % 4) + 1) + ")");
  scene.setProperty("--x", 8 + ((turn * 23) % 56) + "%");
  scene.setProperty("--h", 34 + ((turn * 17) % 26) + "%");
  $("#no").textContent = no;
  $("#name").textContent = name;
  $("#words").textContent = words;
  if (!ways.length) found.add(no);
  $("#found").textContent = "찾은 끝 " + found.size + " / " + ends;
  const buttons = ways.map(([say, to]) => { const way = make("button", "way", say); way.onclick = () => { path.push(to); show(); }; return way; });
  if (!buttons.length) { const again = make("button", "btn", found.size < ends ? "끝! 다른 길도 가 볼까요?" : "모든 끝을 찾았어요. 처음부터 다시"); again.onclick = () => { path = [first]; show(); }; buttons.push(again); }
  $("#ways").replaceChildren(...buttons);
  $("#path").replaceChildren(...path.map((step, i) => { const item = make("li"), link = make("button", "", (pages.get(step) || { name: step }).name); link.onclick = () => { path = path.slice(0, i + 1); show(); }; item.append(link); return item; }));
};
show();`,
    }),
  },
];
