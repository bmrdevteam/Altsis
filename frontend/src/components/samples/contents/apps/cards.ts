import type { TAppSample } from "../../types";

export const cards: TAppSample = {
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
};
