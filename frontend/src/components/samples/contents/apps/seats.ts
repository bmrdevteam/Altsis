import type { TAppSample } from "../../types";
import { NAMES } from "./names";

export const seats: TAppSample = {
  // 짜임: 위에서 내려다본 교실. 짝 책상과 통로
  id: "app-seats",
  mode: "site",
  app: true,
  group: "room",
  make: () => ({
    name: "자리 바꾸기",
    side: `<span class="row"><button class="chip" id="pair">짝으로 앉기</button>
<button class="chip" id="view">교탁에서 보기</button>
</span>`,
    data: [NAMES, { id: "wide", title: "한 줄에 앉는 사람 수", head: ["사람"], rows: [["6"]] }],
    html: `<section class="room" id="room">
<p class="front c1">칠판</p>
<p class="desk">교탁</p>
<div class="seats" id="seats"></div>
</section>
<section class="row mid">
<button class="btn" id="mix">자리 섞기</button>
<button class="btn sub" id="lock" disabled>이 자리에 두기</button>
<span class="dim" id="tip" aria-live="polite"></span>
</section>`,
    foot: "이름은 이 화면에만 있습니다. 정한 자리는 저장되지 않으니 인쇄하거나 사진으로 남겨 두세요.",
    css: `
main { grid-template-rows: 1fr auto; }
.room { display: flex; flex-direction: column; align-items: center; gap: 16px; padding: clamp(14px, 2.6vw, 34px); border: var(--edge); border-radius: min(var(--round), 30px); background: var(--soft); box-shadow: inset 0 0 0 clamp(5px, 1vw, 12px) var(--paper); } .room[data-turn=true] { flex-direction: column-reverse; }
.front { width: min(100%, 560px); padding: 9px; border-radius: min(var(--round), 8px); text-align: center; font-weight: 700; } .desk { padding: 9px 34px; border: 2px solid var(--line); border-radius: min(var(--round), 8px); background: var(--paper); font-weight: 700; }
.seats { flex: 1; display: grid; gap: clamp(8px, 1.5vw, 18px) 4px; width: 100%; align-content: space-evenly; } .room[data-turn=true] .seats { rotate: 180deg; } .room[data-turn=true] .seat { rotate: 180deg; }
.seat { position: relative; min-width: 0; min-height: 68px; padding: 6px 3px; border: 2px solid var(--line); border-radius: min(var(--round), 10px); background: var(--paper); color: var(--ink); font: var(--weight) clamp(13px, 1.8vw, 22px)/1.25 var(--title); }
.seat[data-gap=true] { margin-left: clamp(8px, 2.4vw, 34px); } .seat[data-held=true] { border-color: var(--site); background: var(--site); color: var(--onsite); } .seat[data-pick=true] { outline: 4px solid var(--ink); outline-offset: 2px; }
.seat.move { animation: drop .4s backwards; } @keyframes drop { from { opacity: 0; translate: 0 -26px; } }`,
    script: `
let seats = namesOf("names"), held = new Set(), pick = -1, pair = true, moved = false;
const wide = Math.min(10, Math.max(1, Number((rowsOf("wide")[0] || [6])[0]) || 6));
const draw = () => {
  $("#seats").style.gridTemplateColumns = "repeat(" + wide + ", minmax(0, 1fr))";
  $("#seats").replaceChildren(...seats.map((name, i) => {
    const seat = make("button", "seat" + (moved && !held.has(name) ? " move" : ""), name);
    seat.style.animationDelay = i * 25 + "ms";
    seat.dataset.held = held.has(name);
    seat.dataset.pick = pick === i;
    seat.dataset.gap = i % wide > 0 && (!pair || (i % wide) % 2 === 0);
    seat.onclick = () => {
      if (pick < 0) pick = i;
      else { [seats[pick], seats[i]] = [seats[i], seats[pick]]; pick = -1; }
      draw();
    };
    return seat;
  }));
  moved = false;
  $("#pair").setAttribute("aria-pressed", pair);
  $("#lock").disabled = pick < 0;
  $("#lock").textContent = held.has(seats[pick]) ? "놓아주기" : "이 자리에 두기";
  $("#tip").textContent = pick < 0 ? (held.size ? "색칠한 자리는 섞어도 그대로예요" : "이름을 누르면 바꾸거나 붙잡아 둘 수 있어요") : seats[pick] + ": 바꿀 자리를 누르세요";
};
$("#mix").onclick = () => { const free = mix(seats.filter((name) => !held.has(name))); seats = seats.map((name) => (held.has(name) ? name : free.pop())); pick = -1; moved = true; ring(520, 780); draw(); };
$("#lock").onclick = () => { const name = seats[pick]; held.has(name) ? held.delete(name) : held.add(name); pick = -1; draw(); };
$("#pair").onclick = () => { pair = !pair; draw(); };
$("#view").onclick = () => { const turn = $("#room").dataset.turn !== "true"; $("#room").dataset.turn = turn; $("#view").setAttribute("aria-pressed", turn); };
draw();`,
  }),
};
