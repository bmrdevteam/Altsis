import type { TAppSample } from "../../types";

export const quiz: TAppSample = {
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
};
