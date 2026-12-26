import type { TAppSample } from "../../types";

export const vote: TAppSample = {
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
};
