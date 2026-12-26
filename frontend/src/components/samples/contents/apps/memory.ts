import type { TAppSample } from "../../types";

export const memory: TAppSample = {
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
};
