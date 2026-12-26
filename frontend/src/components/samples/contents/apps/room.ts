/** 웹앱: 학급 살림 */
import type { TAppSample } from "../../types";
import { NAMES } from "./names";

export const ROOM_APPS: TAppSample[] = [
  {
    // 짜임: 크기가 다른 칸을 맞춘 대시보드. 아침에 켜 두는 화면
    id: "app-today",
    mode: "site",
    app: true,
    group: "room",
    make: ({ day }) => ({
      name: "오늘의 교실",
      side: `<span class="dim" id="date"></span>`,
      data: [
        {
          id: "hours",
          title: "오늘 시간표 (시각은 09:00처럼 적습니다)",
          head: ["교시", "시작", "끝", "수업"],
          rows: [
            ["1", "09:00", "09:45", "국어"],
            ["2", "09:55", "10:40", "수학"],
            ["3", "10:50", "11:35", "과학"],
            ["4", "11:45", "12:30", "체육"],
            ["점심", "12:30", "13:30", "점심시간"],
            ["5", "13:30", "14:15", "프로젝트"],
            ["6", "14:25", "15:10", "프로젝트"],
          ],
        },
        { id: "todo", title: "오늘 할 일", head: ["할 일"], rows: [["가정통신문 회신서 내기"], ["실내화 가져가기"], ["모둠 발표 자료 마무리"], ["화분에 물 주기"]] },
        { id: "note", title: "한마디와 급식", head: ["오늘의 한마디", "급식"], rows: [["모르는 것을 묻는 사람이 가장 많이 배웁니다.", "보리밥, 된장국, 닭갈비, 깍두기, 귤"]] },
        { id: "days", title: "기다리는 날 (2027-03-02처럼 적습니다)", head: ["무엇", "날"], rows: [["현장체험학습", day(9).key], ["학급 발표회", day(24).key]] },
      ],
      html: `<section class="tile clock">
<p class="title now" id="clock"></p>
<p class="title" id="next"></p>
</section>
<section class="tile plan">
<h2>시간표</h2>
<ol id="hours"></ol>
</section>
<section class="tile todo">
<h2>오늘 할 일</h2>
<ul id="todos"></ul>
</section>
<section class="word c1">
<p class="title" id="word"></p>
</section>
<section class="tile food">
<h2>급식</h2>
<ul id="food"></ul>
</section>
<section class="days" id="days"></section>`,
      foot: "표시한 할 일은 화면을 닫으면 지워집니다. 시간표와 할 일은 글을 고쳐 바꿉니다.",
      css: `
main { grid-template-columns: 1.25fr 1fr 1fr; grid-template-areas: "clock clock plan" "word todo plan" "food todo days"; grid-template-rows: 1.25fr auto auto; max-width: none; }
.clock { grid-area: clock; display: grid; align-content: center; } .plan { grid-area: plan; } .todo { grid-area: todo; } .word { grid-area: word; } .food { grid-area: food; } .days { grid-area: days; }
.now { font-size: clamp(76px, min(14vw, 24vh), 200px); line-height: 1; letter-spacing: -.03em; font-variant-numeric: tabular-nums; } #next { font-size: clamp(20px, 2.4vw, 32px); color: var(--site); }
.tile h2 { margin-bottom: 12px; font-size: 22px; }
#hours li { display: grid; grid-template-columns: 2.6em 1fr auto; gap: 8px; align-items: center; min-height: 48px; padding: 6px 12px; border-radius: min(var(--round), 12px); font-size: 19px; } #hours b { font-weight: 700; } #hours [data-state=past] { opacity: .6; } #hours [data-state=now] { background: var(--site); color: var(--onsite); font-weight: 700; } #hours [data-state=now] .dim { color: inherit; }
#todos label { display: flex; align-items: center; gap: 12px; min-height: 46px; font-size: 19px; } #todos input { flex: none; width: 24px; height: 24px; accent-color: var(--site); } #todos label:has(:checked) { color: var(--dim); text-decoration: line-through; }
.word { display: grid; align-content: center; padding: clamp(18px, 2.4vw, 32px); border: var(--edge); border-radius: var(--corner); font-size: clamp(21px, 2.1vw, 31px); }
#food { display: flex; flex-wrap: wrap; gap: 8px; } #food li { padding: 6px 14px; border-radius: min(var(--round), 99px); background: var(--soft); font-size: 18px; }
.days { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 12px; } .days div { display: grid; align-content: center; justify-items: center; padding: 12px 6px; border-radius: min(var(--round), 22px); text-align: center; } .days strong { font: var(--weight) clamp(28px, 3.4vw, 50px)/1.1 var(--title); }
@media (max-width: 900px) { main { grid-template-columns: 1fr; grid-template-areas: "clock" "plan" "todo" "word" "days" "food"; grid-template-rows: none; } }`,
      script: `
const hours = rowsOf("hours"), [word = "", food = ""] = rowsOf("note")[0] || [];
const show = (more) => new Intl.DateTimeFormat("ko-KR", more);
const time = show({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }), date = show({ month: "long", day: "numeric", weekday: "long" }), key = show({ year: "numeric", month: "2-digit", day: "2-digit" });
const minutes = (text) => { const [h, m] = text.split(":").map(Number); return h * 60 + m; };
const today = (now) => Date.parse(key.formatToParts(now).filter(({ type }) => /year|month|day/.test(type)).map(({ value }) => value).join("-"));
$("#word").textContent = word;
$("#food").append(...food.split(",").filter(Boolean).map((one) => make("li", "", one.trim())));
$("#todos").append(...rowsOf("todo").map(([text]) => { const item = make("li"), label = make("label"); label.append(make("input", "", "", { type: "checkbox" }), make("span", "", text)); item.append(label); return item; }));
const lines = hours.map(([no, from, to, name]) => { const line = make("li"); line.append(make("b", "", no), make("span", "", name), make("span", "dim small", from + "–" + to)); return line; });
$("#hours").append(...lines);
const paint = () => {
  const now = new Date(), clock = time.format(now), at = minutes(clock);
  $("#clock").textContent = clock;
  $("#date").textContent = date.format(now);
  hours.forEach(([, from, to], i) => { lines[i].dataset.state = at >= minutes(to) ? "past" : at >= minutes(from) ? "now" : "next"; });
  const on = hours.find(([, from, to]) => at >= minutes(from) && at < minutes(to)), soon = hours.find(([, from]) => at < minutes(from));
  $("#next").textContent = on ? on[3] + " · " + (minutes(on[2]) - at) + "분 남았어요" : soon ? soon[3] + "까지 " + (minutes(soon[1]) - at) + "분" : "오늘 수업이 끝났어요";
  $("#days").replaceChildren(...rowsOf("days").map(([name, day], i) => { const left = Math.round((Date.parse(day) - today(now)) / 86400000), box = make("div", tone(i + 1).trim()); box.append(make("strong", "", left > 0 ? "D-" + left : left ? "지났어요" : "오늘!"), make("span", "", name)); return box; }));
};
paint();
setInterval(paint, 5000);`,
    }),
  },
  {
    // 짜임: 위에서 내려다본 교실. 짝 책상과 통로
    id: "app-seats",
    mode: "site",
    app: true,
    group: "room",
    make: () => ({
      name: "자리 바꾸기",
      side: `<span class="row"><button class="chip" id="pair">짝으로 앉기</button><button class="chip" id="view">교탁에서 보기</button></span>`,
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
  },
];
