import type { TSample } from "../types";

/** 웹앱에서 함께 쓰는 모양. 색과 글꼴은 고른 스타일의 것이다 */
const PANEL = `
.app { max-width: 1128px; margin: 0 auto; padding-block: 40px 56px; }
section.cover { align-content: center; min-height: 300px; padding-block: 40px; } .cover h1 { font-size: clamp(34px, 5vw, 54px); }
.cover .art { left: auto; width: 46%; mask-image: linear-gradient(90deg, transparent, #000 45%); }
@media (max-width: 760px) { .cover .art { height: 150px !important; mask-image: none; } section.cover { padding-block: 32px 0; } }
.panel { display: grid; gap: 22px; padding: clamp(22px, 4vw, 44px); border: 1px solid var(--line); border-radius: var(--corner); background: var(--paper); }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.app .go, .app .more, .app .pick { min-height: 48px; }
.app label { font-weight: 700; }
.app textarea, .app input { width: 100%; padding: 14px; border: 1px solid var(--line); border-radius: min(var(--corner), 14px); background: var(--soft); color: var(--ink); font: 17px/1.6 var(--text); }
.app input[type=number] { width: 96px; }
.app textarea:focus-visible, .app input:focus-visible, .pick:focus-visible { outline: 3px solid var(--spark); outline-offset: 2px; }
.big { font: var(--weight) clamp(40px, 9vw, 92px)/1.15 var(--title); text-align: center; }
.note { color: var(--dim); }
.app [hidden] { display: none; }`;

const QUIZ = `
/* 문제를 고치려면 여기만 바꾸세요. answer는 맞는 답의 차례(0부터)입니다. */
const QUESTIONS = [
  { q: "식물이 빛을 받아 양분을 만드는 일은?", options: ["호흡", "광합성", "증산", "발아"], answer: 1, why: "잎의 엽록체에서 빛으로 물과 이산화 탄소를 양분으로 바꿉니다." },
  { q: "물이 수증기로 바뀌는 것은?", options: ["응결", "응고", "증발", "융해"], answer: 2, why: "액체인 물이 겉면에서 기체가 되는 것이 증발입니다." },
  { q: "지구에서 가장 넓은 바다는?", options: ["대서양", "인도양", "북극해", "태평양"], answer: 3, why: "태평양은 지구 겉면의 약 3분의 1을 덮습니다." },
  { q: "소리가 지나갈 수 없는 곳은?", options: ["물속", "진공", "철", "공기"], answer: 1, why: "소리는 떨림을 전해 줄 물질이 있어야 합니다." },
];
const $ = (id) => document.getElementById(id);
let at = 0, right = 0, done = false;
const show = () => {
  const item = QUESTIONS[at];
  done = false;
  $("count").textContent = (at + 1) + " / " + QUESTIONS.length;
  $("fill").style.width = (at / QUESTIONS.length) * 100 + "%";
  $("question").textContent = item.q;
  $("why").textContent = "";
  $("next").hidden = true;
  $("options").replaceChildren(...item.options.map((text, i) => {
    const button = document.createElement("button");
    button.className = "pick";
    button.textContent = text;
    button.onclick = () => choose(i);
    return button;
  }));
};
const choose = (i) => {
  if (done) return;
  done = true;
  const { answer, why } = QUESTIONS[at];
  if (i === answer) right += 1;
  [...$("options").children].forEach((button, n) => {
    button.dataset.state = n === answer ? "right" : n === i ? "wrong" : "off";
  });
  $("why").textContent = (i === answer ? "맞았어요! " : "아쉬워요. ") + why;
  $("fill").style.width = ((at + 1) / QUESTIONS.length) * 100 + "%";
  $("next").textContent = at + 1 < QUESTIONS.length ? "다음 문제" : "결과 보기";
  $("next").hidden = false;
  $("next").focus();
};
$("next").onclick = () => {
  at += 1;
  if (at < QUESTIONS.length) return show();
  $("play").hidden = true;
  $("result").hidden = false;
  $("score").textContent = QUESTIONS.length + "문제 가운데 " + right + "개";
  $("word").textContent = right === QUESTIONS.length ? "모두 맞혔어요. 문제를 직접 만들어 볼까요?" : "틀린 문제는 배울 거리예요. 한 번 더 해 볼까요?";
};
$("again").onclick = () => { at = 0; right = 0; $("play").hidden = false; $("result").hidden = true; show(); };
show();`;

const PICKER = `
const $ = (id) => document.getElementById(id);
const names = () => $("names").value.split(/[\\n,]+/).map((name) => name.trim()).filter(Boolean);
const mix = (list) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
let left = [], timer = 0;
const count = () => { left = []; $("left").textContent = names().length + "명이 있어요"; };
$("names").oninput = count;
$("one").onclick = () => {
  const all = names();
  if (!all.length) { $("name").textContent = "이름을 적어 주세요"; return; }
  if (!left.length) left = mix(all);
  clearInterval(timer);
  let turn = 0;
  timer = setInterval(() => {
    $("name").textContent = all[Math.floor(Math.random() * all.length)];
    turn += 1;
    if (turn < 14) return;
    clearInterval(timer);
    $("name").textContent = left.pop();
    $("left").textContent = left.length ? "아직 " + left.length + "명이 남았어요" : "모두 한 번씩 뽑혔어요. 다음에는 처음부터 다시 뽑아요";
  }, 60);
};
$("team").onclick = () => {
  const size = Math.max(2, Number($("size").value) || 4);
  const all = mix(names());
  const teams = Array.from({ length: Math.max(1, Math.round(all.length / size)) }, () => []);
  all.forEach((name, i) => teams[i % teams.length].push(name));
  $("teams").replaceChildren(...teams.filter((team) => team.length).map((team, i) => {
    const box = document.createElement("div");
    const title = document.createElement("h3");
    const list = document.createElement("p");
    title.textContent = (i + 1) + "모둠";
    list.textContent = team.join(", ");
    box.append(title, list);
    return box;
  }));
};
count();`;

const TIMER = `
const $ = (id) => document.getElementById(id);
const LENGTH = 2 * Math.PI * 140;
let total = 300, left = 300, end = 0, timer = 0;
const paint = () => {
  const seconds = Math.ceil(left);
  $("clock").textContent = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  $("ring").style.strokeDashoffset = LENGTH * (1 - left / total);
  $("start").textContent = timer ? "멈추기" : left < total && left > 0 ? "이어 하기" : "시작";
};
const bell = () => {
  try {
    const audio = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach((after) => {
      const sound = audio.createOscillator(), volume = audio.createGain();
      sound.frequency.value = 880;
      volume.gain.setValueAtTime(0.25, audio.currentTime + after);
      volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + after + 0.3);
      sound.connect(volume).connect(audio.destination);
      sound.start(audio.currentTime + after);
      sound.stop(audio.currentTime + after + 0.3);
    });
  } catch (error) { /* 소리를 낼 수 없는 기기에서는 화면으로만 알린다 */ }
};
const stop = () => { clearInterval(timer); timer = 0; };
const tick = () => {
  left = Math.max(0, (end - Date.now()) / 1000);
  if (!left) { stop(); $("say").textContent = "시간이 다 되었어요"; bell(); }
  paint();
};
const set = (minutes) => { stop(); total = left = Math.min(180, Math.max(0.5, minutes)) * 60; $("say").textContent = "준비되면 시작을 누르세요"; paint(); };
document.querySelectorAll("[data-minutes]").forEach((button) => { button.onclick = () => set(Number(button.dataset.minutes)); });
$("own").onchange = () => set(Number($("own").value) || 5);
$("reset").onclick = () => set(total / 60);
$("start").onclick = () => {
  if (timer) { left = Math.max(0, (end - Date.now()) / 1000); stop(); return paint(); }
  if (!left) left = total;
  end = Date.now() + left * 1000;
  timer = setInterval(tick, 200);
  $("say").textContent = $("todo").value || "집중!";
  paint();
};
$("ring").style.strokeDasharray = LENGTH;
paint();`;

const SEATS = `
const $ = (id) => document.getElementById(id);
const names = () => $("names").value.split(/[\\n,]+/).map((name) => name.trim()).filter(Boolean);
let seats = [], held = new Set(), first = -1;
const draw = () => {
  const columns = Math.min(10, Math.max(1, Number($("columns").value) || 5));
  $("room").style.gridTemplateColumns = "repeat(" + columns + ", minmax(0, 1fr))";
  $("room").replaceChildren(...seats.map((name, i) => {
    const seat = document.createElement("button");
    seat.className = "seat";
    seat.textContent = name;
    seat.dataset.held = held.has(name);
    seat.dataset.first = first === i;
    seat.onclick = () => {
      if (first < 0) first = i;
      else {
        if (first === i) held.has(name) ? held.delete(name) : held.add(name);
        else [seats[first], seats[i]] = [seats[i], seats[first]];
        first = -1;
      }
      draw();
    };
    return seat;
  }));
};
const fill = () => { seats = names(); held = new Set([...held].filter((name) => seats.includes(name))); first = -1; draw(); };
$("mix").onclick = () => {
  const free = seats.filter((name) => !held.has(name));
  for (let i = free.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [free[i], free[j]] = [free[j], free[i]];
  }
  seats = seats.map((name) => (held.has(name) ? name : free.pop()));
  first = -1;
  draw();
};
$("names").onchange = fill;
$("columns").onchange = draw;
fill();`;

const STUDENTS = Array.from({ length: 20 }, (_, i) => `학생 ${i + 1}`).join("\n");

export const APPS: TSample[] = [
  {
    id: "app-quiz",
    mode: "site",
    group: "app",
    make: ({ school }) => ({
      name: "배움 확인 퀴즈",
      menu: [],
      blocks: [
        { kind: "hero", kicker: `${school} · 과학`, title: "네 문제로\n되짚어 보기", text: "답을 고르면 바로 까닭을 알려 줍니다. 점수는 남지 않으니 편하게 해 보세요." },
        {
          kind: "app",
          html: `<div class="panel" id="play">
<div class="row"><span class="kicker">문제</span><span class="note" id="count"></span></div>
<div class="track"><i id="fill"></i></div>
<h2 id="question"></h2>
<div class="options" id="options"></div>
<p id="why" aria-live="polite"></p>
<div><button class="go" id="next" hidden>다음 문제</button></div>
</div>
<div class="panel" id="result" hidden>
<p class="big" id="score"></p>
<p class="note" id="word" style="text-align:center"></p>
<div class="row" style="justify-content:center"><button class="go" id="again">다시 풀기</button></div>
</div>`,
        },
      ],
      foot: "문제는 문서 끝 스크립트의 QUESTIONS에서 고칩니다.",
      css: `${PANEL}
.track { height: 8px; background: var(--soft); } .track i { display: block; width: 0; height: 100%; background: var(--site); transition: width .3s; }
.options { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); gap: 12px; }
.pick { padding: 16px 20px; border: 2px solid var(--line); border-radius: min(var(--corner), 18px); background: var(--paper); color: var(--ink); font: 700 18px/1.5 var(--text); text-align: left; cursor: pointer; }
.pick:not([data-state]):hover { border-color: var(--site); }
.pick[data-state] { cursor: default; } .pick[data-state=off] { opacity: .45; }
.pick[data-state=right] { border-color: #1a7f4b; background: #e3f5ea; color: #0f5230; } .pick[data-state=right]::after { content: " ✓"; }
.pick[data-state=wrong] { border-color: #b3261e; background: #fdeceb; color: #7d1a14; } .pick[data-state=wrong]::after { content: " ✕"; }`,
      script: QUIZ,
    }),
  },
  {
    id: "app-picker",
    mode: "site",
    group: "app",
    make: () => ({
      name: "발표자·모둠 뽑기",
      menu: [],
      blocks: [
        { kind: "hero", kicker: "수업 도구", title: "누가\n먼저 할까?", text: "모두가 한 번씩 뽑힐 때까지 같은 사람이 다시 나오지 않습니다." },
        {
          kind: "app",
          html: `<div class="panel">
<p class="big" id="name" aria-live="polite">준비됐나요?</p>
<p class="note" id="left" style="text-align:center"></p>
<div class="row" style="justify-content:center"><button class="go" id="one">한 명 뽑기</button></div>
<hr>
<div class="row"><label for="size">한 모둠에</label><input type="number" id="size" value="4" min="2" max="10"><span>명쯤</span><button class="more" id="team">모둠 만들기</button></div>
<div class="cards" id="teams"></div>
<label for="names">이름 (한 줄에 한 명)</label>
<textarea id="names" rows="8">${STUDENTS}</textarea>
</div>`,
        },
      ],
      foot: "이름은 이 화면에만 있고 어디에도 보내지 않습니다. 늘 쓰는 이름은 문서를 고쳐 넣어 두세요.",
      css: `${PANEL}
.app hr { width: 100%; border: 0; border-top: 1px solid var(--line); } .app #teams:empty { display: none; } .app .cards > div { padding: 20px; }`,
      script: PICKER,
    }),
  },
  {
    id: "app-timer",
    mode: "site",
    group: "app",
    make: () => ({
      name: "수업 타이머",
      menu: [],
      blocks: [
        { kind: "hero", kicker: "수업 도구", title: "시간이\n보이는 수업", text: "남은 시간을 크게 보여 주고, 다 되면 소리로 알려 줍니다." },
        {
          kind: "app",
          html: `<div class="panel">
<div class="dial"><svg viewBox="0 0 320 320" aria-hidden="true"><circle cx="160" cy="160" r="140"></circle><circle id="ring" cx="160" cy="160" r="140"></circle></svg><div><p class="big" id="clock" role="timer">05:00</p><p class="note" id="say" aria-live="polite">준비되면 시작을 누르세요</p></div></div>
<div class="row" style="justify-content:center"><button class="go" id="start">시작</button><button class="more" id="reset">처음부터</button></div>
<div class="row" style="justify-content:center"><button class="pick" data-minutes="1">1분</button><button class="pick" data-minutes="3">3분</button><button class="pick" data-minutes="5">5분</button><button class="pick" data-minutes="10">10분</button><button class="pick" data-minutes="25">25분</button><input type="number" id="own" min="1" max="180" placeholder="분" aria-label="몇 분"></div>
<label for="todo">지금 할 일</label>
<input id="todo" value="모둠에서 생각 나누기">
</div>`,
        },
      ],
      foot: "칠판에 띄워 두고 쓰세요. 화면이 꺼지지 않게 기기의 화면 보호기를 꺼 두면 좋습니다.",
      css: `${PANEL}
.dial { position: relative; width: min(100%, 420px); margin: 0 auto; } .dial svg { display: block; transform: rotate(-90deg); } .dial div { position: absolute; inset: 0; display: grid; align-content: center; text-align: center; }
.dial circle { fill: none; stroke: var(--soft); stroke-width: 18; } .dial #ring { stroke: var(--site); transition: stroke-dashoffset .2s linear; } .dial .big { font-size: clamp(48px, 11vw, 84px); font-variant-numeric: tabular-nums; }
.pick { padding: 10px 20px; border: 1px solid var(--line); border-radius: var(--round); background: var(--soft); color: var(--ink); font: 700 16px/1.4 var(--text); cursor: pointer; }`,
      script: TIMER,
    }),
  },
  {
    id: "app-seats",
    mode: "site",
    group: "app",
    make: () => ({
      name: "자리 바꾸기",
      menu: [],
      blocks: [
        { kind: "hero", kicker: "학급 도구", title: "새 자리,\n새 이웃", text: "자리를 섞고, 앞자리가 필요한 학생은 그 자리에 붙잡아 둡니다." },
        {
          kind: "app",
          html: `<div class="panel">
<div class="row"><button class="go" id="mix">자리 섞기</button><label for="columns">한 줄에</label><input type="number" id="columns" value="5" min="1" max="10"><span>자리</span></div>
<p class="front">칠판</p>
<div class="room" id="room"></div>
<p class="note">두 자리를 차례로 누르면 서로 바뀝니다. 같은 자리를 두 번 누르면 그 자리에 붙잡아 두거나 놓아줍니다.</p>
<label for="names">이름 (한 줄에 한 명)</label>
<textarea id="names" rows="8">${STUDENTS}</textarea>
</div>`,
        },
      ],
      foot: "정한 자리는 저장되지 않습니다. 다 정한 뒤 인쇄하거나 사진으로 남겨 두세요.",
      css: `${PANEL}
.front { padding: 10px; background: var(--deep); color: var(--on); text-align: center; font-weight: 700; } .room { display: grid; gap: 10px; }
.seat { min-height: 62px; padding: 8px 4px; border: 2px solid var(--line); border-radius: min(var(--corner), 14px); background: var(--soft); color: var(--ink); font: 700 clamp(13px, 2.4vw, 17px)/1.3 var(--text); cursor: pointer; }
.seat[data-held=true] { border-color: var(--site); background: var(--site); color: #fff; } .seat[data-first=true] { outline: 3px dashed var(--site); outline-offset: 2px; }`,
      script: SEATS,
    }),
  },
];
