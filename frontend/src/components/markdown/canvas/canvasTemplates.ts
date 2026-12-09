import { CANVAS_HTML_STARTER } from "./canvasModel";

/**
 * 캔버스 시작 템플릿. 외부 라이브러리 없이 순수 HTML/CSS/JS로만 쓴다
 * (오프라인·외부 요청 없이 동작, 학생이 읽고 고치기 쉽게).
 * 고칠 데이터는 각 파일 맨 위 <script>에 모아 둔다.
 */
/** 템플릿에서 학생이 고칠 곳을 알리는 주석 표시. 템플릿을 고르면 커서가 이 줄로 간다. */
export const TEMPLATE_EDIT_MARK = "// ▼";

export type CanvasTemplate = {
  id: string;
  label: string;
  description: string;
  html: string;
};

const BASE_STYLE = `* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 20px;
  font-family: system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
  color: #1f2328;
  background: #fff;
}
button {
  font: inherit;
  padding: 8px 14px;
  border: 1px solid #c9ced6;
  border-radius: 8px;
  background: #f6f8fa;
  cursor: pointer;
}
button:hover { background: #eef1f4; }
button.primary { color: #fff; background: #2563eb; border-color: #2563eb; }
button.primary:hover { background: #1d4ed8; }`;

const doc = (title: string, style: string, body: string) => `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<style>
${BASE_STYLE}
${style}
</style>
</head>
<body>
${body}
</body>
</html>`;

const BAR_CHART = doc(
  "막대 그래프",
  `h1 { margin: 0 0 16px; font-size: 20px; }
.chart { display: flex; align-items: flex-end; gap: 14px; height: 280px; padding: 0 8px; border-bottom: 2px solid #c9ced6; }
.bar { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; }
.fill { width: 100%; max-width: 64px; border-radius: 6px 6px 0 0; background: #2563eb; transition: height 0.6s ease; }
.value { margin-bottom: 4px; font-size: 13px; font-weight: 600; }
.labels { display: flex; gap: 14px; padding: 6px 8px 0; }
.labels span { flex: 1; text-align: center; font-size: 13px; color: #57606a; }`,
  `<h1 id="title"></h1>
<div class="chart" id="chart"></div>
<div class="labels" id="labels"></div>

<script>
// ▼ 여기 값만 바꾸면 그래프가 바뀝니다
const TITLE = "우리 반 좋아하는 계절";
const DATA = [
  { label: "봄", value: 8 },
  { label: "여름", value: 12 },
  { label: "가을", value: 6 },
  { label: "겨울", value: 4 },
];
const COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#dc2626", "#7c3aed", "#0891b2"];

document.getElementById("title").textContent = TITLE;
const max = Math.max(...DATA.map((d) => d.value), 1);
const chart = document.getElementById("chart");
const labels = document.getElementById("labels");

DATA.forEach((d, i) => {
  const bar = document.createElement("div");
  bar.className = "bar";
  bar.innerHTML = '<div class="value">' + d.value + '</div><div class="fill"></div>';
  const fill = bar.querySelector(".fill");
  fill.style.background = COLORS[i % COLORS.length];
  fill.style.height = "0%";
  chart.appendChild(bar);
  // 한 박자 늦게 높이를 줘서 자라나는 효과
  setTimeout(() => { fill.style.height = (d.value / max) * 90 + "%"; }, 50);

  const label = document.createElement("span");
  label.textContent = d.label;
  labels.appendChild(label);
});
</script>`
);

const QUIZ = doc(
  "퀴즈",
  `.card { max-width: 560px; margin: 0 auto; }
.progress { font-size: 13px; color: #57606a; margin-bottom: 8px; }
h2 { margin: 0 0 16px; font-size: 20px; line-height: 1.4; }
.choices { display: grid; gap: 8px; }
.choices button { text-align: left; padding: 12px 14px; }
.choices button.correct { background: #dcfce7; border-color: #16a34a; }
.choices button.wrong { background: #fee2e2; border-color: #dc2626; }
.feedback { min-height: 24px; margin: 14px 0; font-weight: 600; }
.result { text-align: center; padding: 40px 0; }
.result strong { display: block; font-size: 40px; margin: 8px 0 16px; }`,
  `<div class="card" id="app"></div>

<script>
// ▼ 문제를 고치거나 더하세요. answer는 정답 보기의 순서(0부터)입니다.
const QUESTIONS = [
  { q: "대한민국의 수도는?", choices: ["부산", "서울", "대전", "광주"], answer: 1 },
  { q: "물이 끓는 온도(1기압)는?", choices: ["50℃", "80℃", "100℃", "120℃"], answer: 2 },
  { q: "3 × 7 = ?", choices: ["21", "24", "18", "27"], answer: 0 },
];

const app = document.getElementById("app");
let index = 0;
let score = 0;

function showQuestion() {
  const item = QUESTIONS[index];
  app.innerHTML =
    '<div class="progress">' + (index + 1) + " / " + QUESTIONS.length + "</div>" +
    "<h2></h2><div class=\\"choices\\"></div><div class=\\"feedback\\"></div>";
  app.querySelector("h2").textContent = item.q;
  const box = app.querySelector(".choices");
  item.choices.forEach((text, i) => {
    const btn = document.createElement("button");
    btn.textContent = text;
    btn.onclick = () => choose(i, btn);
    box.appendChild(btn);
  });
}

function choose(i, btn) {
  const item = QUESTIONS[index];
  const buttons = app.querySelectorAll(".choices button");
  buttons.forEach((b) => (b.disabled = true));
  buttons[item.answer].classList.add("correct");
  const feedback = app.querySelector(".feedback");
  if (i === item.answer) {
    score += 1;
    feedback.textContent = "정답입니다!";
  } else {
    btn.classList.add("wrong");
    feedback.textContent = "아쉬워요. 정답은 '" + item.choices[item.answer] + "'";
  }
  const next = document.createElement("button");
  next.className = "primary";
  next.textContent = index + 1 < QUESTIONS.length ? "다음 문제" : "결과 보기";
  next.onclick = () => {
    index += 1;
    if (index < QUESTIONS.length) showQuestion();
    else showResult();
  };
  app.appendChild(next);
}

function showResult() {
  app.innerHTML =
    '<div class="result">내 점수<strong>' + score + " / " + QUESTIONS.length +
    '</strong><button class="primary">다시 풀기</button></div>';
  app.querySelector("button").onclick = () => {
    index = 0;
    score = 0;
    showQuestion();
  };
}

showQuestion();
</script>`
);

const TIMER = doc(
  "타이머",
  `body { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; padding: 16px; }
.time { font-size: min(22vw, 120px); font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: 2px; }
.time.done { color: #dc2626; animation: blink 1s steps(2) infinite; }
@keyframes blink { 50% { opacity: 0.3; } }
.row { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 16px; }`,
  `<div class="time" id="time">05:00</div>
<div class="row" id="presets"></div>
<div class="row">
  <button class="primary" id="start">시작</button>
  <button id="reset">처음으로</button>
</div>

<script>
// ▼ 빠른 선택 버튼(분)
const PRESETS = [1, 3, 5, 10];
let total = 5 * 60; // 처음 시간(초)

let left = total;
let timer = null;
const timeEl = document.getElementById("time");
const startBtn = document.getElementById("start");

function render() {
  const m = String(Math.floor(left / 60)).padStart(2, "0");
  const s = String(left % 60).padStart(2, "0");
  timeEl.textContent = m + ":" + s;
  timeEl.classList.toggle("done", left === 0);
}

function stop() {
  clearInterval(timer);
  timer = null;
  startBtn.textContent = "시작";
}

startBtn.onclick = () => {
  if (timer) return stop();
  if (left === 0) left = total;
  startBtn.textContent = "잠깐 멈춤";
  timer = setInterval(() => {
    left -= 1;
    if (left <= 0) {
      left = 0;
      stop();
    }
    render();
  }, 1000);
};

document.getElementById("reset").onclick = () => {
  stop();
  left = total;
  render();
};

PRESETS.forEach((min) => {
  const btn = document.createElement("button");
  btn.textContent = min + "분";
  btn.onclick = () => {
    stop();
    total = min * 60;
    left = total;
    render();
  };
  document.getElementById("presets").appendChild(btn);
});

render();
</script>`
);

const FLASHCARDS = doc(
  "단어 카드",
  `body { display: flex; flex-direction: column; align-items: center; gap: 16px; }
.card { width: min(100%, 420px); height: 220px; perspective: 1000px; cursor: pointer; }
.inner { position: relative; width: 100%; height: 100%; transition: transform 0.5s; transform-style: preserve-3d; }
.card.flipped .inner { transform: rotateY(180deg); }
.face { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 20px; text-align: center; font-size: 28px; font-weight: 600; border-radius: 14px; border: 1px solid #c9ced6; backface-visibility: hidden; }
.front { background: #eff6ff; }
.back { background: #f0fdf4; transform: rotateY(180deg); }
.hint { font-size: 13px; color: #57606a; }
.row { display: flex; gap: 8px; align-items: center; }`,
  `<div class="hint" id="count"></div>
<div class="card" id="card">
  <div class="inner">
    <div class="face front" id="front"></div>
    <div class="face back" id="back"></div>
  </div>
</div>
<div class="hint">카드를 누르면 뒤집힙니다</div>
<div class="row">
  <button id="prev">이전</button>
  <button id="shuffle">섞기</button>
  <button class="primary" id="next">다음</button>
</div>

<script>
// ▼ 앞면 / 뒷면을 고치거나 더하세요
let CARDS = [
  { front: "apple", back: "사과" },
  { front: "library", back: "도서관" },
  { front: "volcano", back: "화산" },
  { front: "friendship", back: "우정" },
];

let i = 0;
const card = document.getElementById("card");

function show() {
  card.classList.remove("flipped");
  document.getElementById("front").textContent = CARDS[i].front;
  document.getElementById("back").textContent = CARDS[i].back;
  document.getElementById("count").textContent = (i + 1) + " / " + CARDS.length;
}

card.onclick = () => card.classList.toggle("flipped");
document.getElementById("next").onclick = () => { i = (i + 1) % CARDS.length; show(); };
document.getElementById("prev").onclick = () => { i = (i - 1 + CARDS.length) % CARDS.length; show(); };
document.getElementById("shuffle").onclick = () => {
  CARDS = CARDS.map((c) => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
  i = 0;
  show();
};

show();
</script>`
);

const PICKER = doc(
  "발표자 뽑기",
  `body { text-align: center; }
.name { margin: 24px 0; min-height: 72px; font-size: 56px; font-weight: 700; }
.name.rolling { color: #9ca3af; }
.list { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin-top: 20px; }
.chip { padding: 4px 10px; font-size: 14px; border-radius: 999px; background: #f1f5f9; }
.chip.picked { text-decoration: line-through; color: #9ca3af; }
label { font-size: 14px; color: #57606a; }`,
  `<div class="name" id="name">누가 될까요?</div>
<button class="primary" id="pick">뽑기</button>
<button id="reset">처음부터</button>
<p><label><input type="checkbox" id="once" checked /> 한 번 뽑힌 사람은 빼기</label></p>
<div class="list" id="list"></div>

<script>
// ▼ 이름을 고치거나 더하세요
const NAMES = ["김하늘", "이바다", "박산", "최별", "정구름", "한빛", "윤솔", "강들"];

const picked = new Set();
const nameEl = document.getElementById("name");

function renderList() {
  const list = document.getElementById("list");
  list.innerHTML = "";
  NAMES.forEach((n) => {
    const chip = document.createElement("span");
    chip.className = "chip" + (picked.has(n) ? " picked" : "");
    chip.textContent = n;
    list.appendChild(chip);
  });
}

document.getElementById("pick").onclick = () => {
  const once = document.getElementById("once").checked;
  const pool = once ? NAMES.filter((n) => !picked.has(n)) : NAMES;
  if (pool.length === 0) {
    nameEl.textContent = "모두 뽑았어요!";
    return;
  }
  const winner = pool[Math.floor(Math.random() * pool.length)];
  // 잠깐 이름이 돌아가는 연출
  nameEl.classList.add("rolling");
  let ticks = 0;
  const roll = setInterval(() => {
    nameEl.textContent = pool[Math.floor(Math.random() * pool.length)];
    ticks += 1;
    if (ticks > 12) {
      clearInterval(roll);
      nameEl.classList.remove("rolling");
      nameEl.textContent = winner;
      picked.add(winner);
      renderList();
    }
  }, 70);
};

document.getElementById("reset").onclick = () => {
  picked.clear();
  nameEl.textContent = "누가 될까요?";
  renderList();
};

renderList();
</script>`
);

export const CANVAS_TEMPLATES: CanvasTemplate[] = [
  { id: "blank", label: "빈 캔버스", description: "아무것도 없는 HTML 뼈대", html: CANVAS_HTML_STARTER.trim() },
  { id: "bar-chart", label: "막대 그래프", description: "값을 바꾸면 그려지는 막대 그래프", html: BAR_CHART },
  { id: "quiz", label: "퀴즈", description: "객관식 문제와 점수", html: QUIZ },
  { id: "timer", label: "타이머", description: "1·3·5·10분 카운트다운", html: TIMER },
  { id: "flashcards", label: "단어 카드", description: "눌러서 뒤집는 암기 카드", html: FLASHCARDS },
  { id: "picker", label: "발표자 뽑기", description: "이름 목록에서 무작위로 뽑기", html: PICKER },
];

/** <title> 내용과 앞뒤 공백을 빼고 비교한다(제목만 바꾼 것은 손대지 않은 것으로 본다). */
function comparable(html: string): string {
  return String(html || "")
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, "<title></title>")
    .trim();
}

/** 코드가 템플릿 그대로(제목만 다를 수 있음)면 그 템플릿 id, 아니면 null */
export function matchCanvasTemplate(html: string): string | null {
  const target = comparable(html);
  const found = CANVAS_TEMPLATES.find((t) => comparable(t.html) === target);
  return found ? found.id : null;
}
