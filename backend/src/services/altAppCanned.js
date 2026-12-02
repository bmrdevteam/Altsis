/**
 * AI 키가 없을 때 앱 스튜디오가 돌려주는 완성 화면.
 * 스크립트 안에 외부 주소는 넣지 않는다.
 */

const ACCENT = "#1f6feb";

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function layout({ title, lead, main, script }) {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  :root { --accent: ${ACCENT}; }
  * { box-sizing: border-box; }
  html, body { height: 100%; min-height: 100dvh; }
  body { margin: 0; font-family: "Pretendard", "Apple SD Gothic Neo", sans-serif; color: #1f2933; background: #f4f7fb; display: flex; flex-direction: column; }
  main { flex: 1; width: 100%; max-width: none; margin: 0; padding: clamp(16px, 3vw, 40px); display: flex; flex-direction: column; gap: 16px; }
  .stack { display: grid; gap: 16px; align-content: start; }
  @media (min-width: 860px) {
    .stack { grid-template-columns: minmax(280px, 0.9fr) minmax(320px, 1.1fr); }
  }
  h1 { margin: 0 0 8px; font-size: 28px; letter-spacing: -0.03em; }
  .lead { margin: 0 0 18px; color: #52606d; line-height: 1.5; }
  .hello { margin: 0 0 14px; font-weight: 700; }
  form, section, .card { background: #fff; border: 1px solid #e4e7eb; border-radius: 16px; padding: 16px; }
  section, .card { margin-top: 14px; }
  label { display: block; margin-bottom: 12px; font-size: 14px; font-weight: 600; }
  input, textarea { width: 100%; margin-top: 6px; padding: 12px; border: 1px solid #cbd2d9; border-radius: 10px; font: inherit; }
  button, .choice { border: 0; border-radius: 10px; padding: 12px 14px; background: var(--accent); color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
  .choice { background: #fff; color: var(--accent); border: 1px solid var(--accent); }
  .choice.on { background: var(--accent); color: #fff; border-color: var(--accent); }
  .row { display: flex; flex-wrap: wrap; gap: 8px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  li { padding: 12px; border-radius: 12px; background: #f5f7fa; }
  .muted { color: #7b8794; font-size: 13px; }
  .status { min-height: 1.4em; margin: 12px 0 0; color: #9b1c1c; }
  .score { font-size: 32px; font-weight: 800; color: var(--accent); margin: 0; }
  .bar { height: 10px; border-radius: 99px; background: #e4e7eb; overflow: hidden; }
  .bar > span { display: block; height: 100%; background: var(--accent); }
</style>
</head>
<body>
<main>
  <h1>${escapeHtml(title)}</h1>
  <p class="lead">${escapeHtml(lead)}</p>
  <div class="stack">
  ${main}
  </div>
  <p class="status" id="status" role="status"></p>
</main>
<script>
function boot(run) {
  if (!window.altsis) return setTimeout(function () { boot(run); }, 30);
  run().catch(function (error) {
    var status = document.getElementById("status");
    if (status) status.textContent = error && error.message ? error.message : "다시 시도해 주세요.";
  });
}
</script>
<script>
${script}
</script>
</body>
</html>`;
}

const readingScript = `
boot(async function () {
  var hello = document.getElementById("hello");
  try {
    var ctx = await altsis.context();
    if (hello && ctx && ctx.user && ctx.user.name) hello.textContent = ctx.user.name + " 님의 독서 기록";
  } catch (error) {}
  var list = document.getElementById("list");
  var seen = {};
  function add(row) {
    if (!row || !row.data || !row._id || seen[row._id]) return;
    seen[row._id] = true;
    var item = document.createElement("li");
    var who = row.createdByName ? " · " + row.createdByName : "";
    item.innerHTML = "<strong></strong><div class='muted'></div>";
    item.querySelector("strong").textContent = (row.data.title || "제목 없음") + (row.data.author ? " · " + row.data.author : "");
    item.querySelector("div").textContent = (row.data.note || "") + who;
    list.prepend(item);
  }
  document.getElementById("form").onsubmit = async function (event) {
    event.preventDefault();
    var created = await altsis.from("entries").insert({
      title: document.getElementById("title").value,
      author: document.getElementById("author").value,
      note: document.getElementById("note").value
    });
    add(created && created.record);
    event.target.reset();
  };
  var result = await altsis.from("entries").select();
  (result.records || []).forEach(add);
});
`;

const quizScript = `
boot(async function () {
  var questions = [
    { q: "물은 몇 도에서 끓나요?", choices: ["0도", "50도", "100도", "200도"], answer: 2 },
    { q: "식물의 잎이 빛을 받는 일을 무엇이라고 하나요?", choices: ["호흡", "광합성", "증발", "응결"], answer: 1 },
    { q: "하루는 몇 시간인가요?", choices: ["12시간", "24시간", "30시간", "48시간"], answer: 1 }
  ];
  var index = 0;
  var score = 0;
  var box = document.getElementById("quiz");
  var saved = {};
  function paint() {
    var item = questions[index];
    if (!item) {
      box.innerHTML = "<p class='score'>" + score + " / " + questions.length + "</p><p>수고했어요. 점수는 이 앱에 남습니다.</p>";
      return;
    }
    box.innerHTML = "<p><strong>" + (index + 1) + ". " + item.q + "</strong></p><div class='row' id='choices'></div>";
    var choices = document.getElementById("choices");
    item.choices.forEach(function (label, choiceIndex) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "choice";
      button.textContent = label;
      button.onclick = async function () {
        var correct = choiceIndex === item.answer;
        if (correct) score += 1;
        await altsis.from("answers").insert({
          question: item.q,
          choice: label,
          correct: correct ? "맞음" : "다름"
        });
        index += 1;
        paint();
      };
      choices.appendChild(button);
    });
  }
  try {
    var result = await altsis.from("answers").select();
    (result.records || []).forEach(function (row) {
      if (row && row.data && row.data.question) saved[row.data.question] = true;
    });
  } catch (error) {}
  paint();
});
`;

const voteScript = `
boot(async function () {
  var options = ["현장학습", "영화 감상", "독서 토론"];
  var list = document.getElementById("result");
  var people = document.getElementById("people");
  async function draw() {
    var result = await altsis.from("votes").select();
    var counts = {};
    options.forEach(function (name) { counts[name] = 0; });
    var total = 0;
    (result.records || []).forEach(function (row) {
      var name = row && row.data && row.data.choice;
      if (!counts.hasOwnProperty(name)) return;
      counts[name] += 1;
      total += 1;
    });
    list.innerHTML = "";
    options.forEach(function (name) {
      var item = document.createElement("li");
      var width = total ? Math.round((counts[name] / total) * 100) : 0;
      item.innerHTML = "<strong></strong><div class='bar'><span></span></div><div class='muted'></div>";
      item.querySelector("strong").textContent = name;
      item.querySelector("span").style.width = width + "%";
      item.querySelector(".muted").textContent = counts[name] + "명";
      list.appendChild(item);
    });
  }
  document.getElementById("choices").onclick = async function (event) {
    var button = event.target.closest("button");
    if (!button) return;
    await altsis.from("votes").insert({ choice: button.getAttribute("data-choice") });
    draw();
  };
  try {
    var listed = await altsis.members();
    if (people && listed && listed.members) {
      people.textContent = listed.members.map(function (person) {
        return person.name + " · " + person.role;
      }).join("   ");
    }
  } catch (error) {}
  draw();
});
`;

const experimentScript = `
boot(async function () {
  var list = document.getElementById("list");
  var seen = {};
  function add(row) {
    if (!row || !row.data || !row._id || seen[row._id]) return;
    seen[row._id] = true;
    var item = document.createElement("li");
    item.innerHTML = "<strong></strong><div></div><div class='muted'></div>";
    item.querySelector("strong").textContent = row.data.title || "실험";
    item.children[1].textContent = row.data.observation || "";
    item.querySelector(".muted").textContent = (row.data.result || "") + (row.createdByName ? " · " + row.createdByName : "");
    list.prepend(item);
  }
  document.getElementById("form").onsubmit = async function (event) {
    event.preventDefault();
    var created = await altsis.from("logs").insert({
      title: document.getElementById("title").value,
      observation: document.getElementById("observation").value,
      result: document.getElementById("result").value
    });
    add(created && created.record);
    event.target.reset();
  };
  document.getElementById("ask").onclick = async function () {
    var answer = await altsis.ai.ask("내가 남긴 실험 기록에서 중요한 점을 짧게 알려 주세요.");
    document.getElementById("answer").textContent = answer && answer.text ? answer.text : "";
  };
  var result = await altsis.from("logs").select();
  (result.records || []).forEach(add);
});
`;

export const CANNED_APPS = {
  reading: {
    title: "독서 기록장",
    description: "읽은 책과 느낀 점을 남기는 앱입니다.",
    reply: "독서 기록장을 만들었습니다. 책 제목, 쓴 사람, 느낀 점을 남길 수 있어요. 오른쪽은 저장되지 않는 예시입니다. 괜찮으면 게시하기를 눌러 주세요.",
    share: { whoCanSubmit: "members", whoCanSee: "own" },
    capabilities: ["context"],
    suggestions: ["표지를 더 크게 보여 줘", "느낀 점 칸을 넓혀 줘", "방금 읽은 책을 위에 보여 줘"],
    dataNeeds: [
      {
        name: "entries",
        label: "독서 기록",
        fields: [
          { key: "title", label: "책 제목", type: "string", required: true },
          { key: "author", label: "쓴 사람", type: "string", required: false },
          { key: "note", label: "느낀 점", type: "string", required: false },
        ],
      },
    ],
    html: layout({
      title: "독서 기록장",
      lead: "읽은 책을 적고, 어떤 점이 남았는지 한 줄로 남겨 보세요.",
      main: `
        <p class="hello" id="hello">오늘의 독서 기록</p>
        <form id="form">
          <label>책 제목<input id="title" required /></label>
          <label>쓴 사람<input id="author" /></label>
          <label>느낀 점<textarea id="note" rows="3"></textarea></label>
          <button type="submit">기록하기</button>
        </form>
        <section>
          <h2>남긴 책</h2>
          <ul id="list"></ul>
        </section>`,
      script: readingScript,
    }),
  },
  quiz: {
    title: "수업 퀴즈",
    description: "문제를 풀고 점수를 확인하는 앱입니다.",
    reply: "퀴즈를 만들었습니다. 보기를 누르면 점수가 바뀌고, 고른 답이 남습니다. 예시를 확인한 뒤 게시하기를 눌러 주세요.",
    share: { whoCanSubmit: "members", whoCanSee: "own" },
    capabilities: [],
    suggestions: ["문제를 하나 더 넣어 줘", "맞히면 초록으로 표시해 줘", "글자를 더 크게 해 줘"],
    dataNeeds: [
      {
        name: "answers",
        label: "퀴즈 답",
        fields: [
          { key: "question", label: "문제", type: "string", required: true },
          { key: "choice", label: "고른 답", type: "string", required: true },
          { key: "correct", label: "맞았는지", type: "string", required: false },
        ],
      },
    ],
    html: layout({
      title: "수업 퀴즈",
      lead: "세 문제를 풀어 보세요. 고른 답은 이 앱에 남습니다.",
      main: `<section id="quiz"></section>`,
      script: quizScript,
    }),
  },
  vote: {
    title: "우리 반 투표",
    description: "하나를 고르고 결과를 함께 보는 앱입니다.",
    reply: "투표를 만들었습니다. 고른 내용은 서로 볼 수 있어요. 예시를 확인한 뒤 게시하기를 눌러 주세요.",
    share: { whoCanSubmit: "members", whoCanSee: "all" },
    capabilities: ["members"],
    suggestions: ["선택지를 하나 더 넣어 줘", "결과를 더 크게 보여 줘", "한 번만 고를 수 있게 해 줘"],
    dataNeeds: [
      {
        name: "votes",
        label: "투표",
        fields: [{ key: "choice", label: "선택", type: "string", required: true }],
      },
    ],
    html: layout({
      title: "우리 반 투표",
      lead: "하나만 고르면 결과가 바로 모입니다.",
      main: `
        <div class="row" id="choices">
          <button type="button" class="choice" data-choice="현장학습">현장학습</button>
          <button type="button" class="choice" data-choice="영화 감상">영화 감상</button>
          <button type="button" class="choice" data-choice="독서 토론">독서 토론</button>
        </div>
        <section>
          <h2>결과</h2>
          <ul id="result"></ul>
          <p class="muted" id="people"></p>
        </section>`,
      script: voteScript,
    }),
  },
  experiment: {
    title: "실험 기록",
    description: "실험 이름, 관찰, 결과를 남기는 앱입니다.",
    reply: "실험 기록을 만들었습니다. 관찰과 결과를 남기고, 내가 남긴 내용에 대해 짧게 물어볼 수 있어요.",
    share: { whoCanSubmit: "members", whoCanSee: "own" },
    capabilities: ["ai"],
    suggestions: ["관찰 칸을 넓혀 줘", "결과를 더 잘 보이게 해 줘", "오늘 날짜를 함께 보여 줘"],
    dataNeeds: [
      {
        name: "logs",
        label: "실험 기록",
        fields: [
          { key: "title", label: "실험 이름", type: "string", required: true },
          { key: "observation", label: "관찰", type: "string", required: false },
          { key: "result", label: "결과", type: "string", required: false },
        ],
      },
    ],
    html: layout({
      title: "실험 기록",
      lead: "무엇을 봤는지, 어떻게 끝났는지 남겨 보세요.",
      main: `
        <form id="form">
          <label>실험 이름<input id="title" required /></label>
          <label>관찰<textarea id="observation" rows="3"></textarea></label>
          <label>결과<input id="result" /></label>
          <button type="submit">기록하기</button>
        </form>
        <section>
          <h2>남긴 실험</h2>
          <ul id="list"></ul>
          <p><button type="button" id="ask">내가 남긴 기록에 대해 물어보기</button></p>
          <p id="answer"></p>
        </section>`,
      script: experimentScript,
    }),
  },
};

export function pickCannedKind(message = "") {
  const text = String(message);
  if (/퀴즈|문제\s*풀|quiz/i.test(text)) return "quiz";
  if (/실험|관찰/.test(text)) return "experiment";
  if (/투표|골라|vote/i.test(text)) return "vote";
  if (/독서|책/.test(text)) return "reading";
  return "reading";
}

export function cannedDraft(kind) {
  const app = CANNED_APPS[kind] || CANNED_APPS.reading;
  return {
    title: app.title,
    description: app.description,
    reply: app.reply,
    html: app.html,
    dataNeeds: app.dataNeeds,
    capabilities: app.capabilities,
    share: app.share,
    suggestions: app.suggestions || [],
  };
}

export function ensureFullHeight(html) {
  const text = String(html || "");
  if (/100dvh/.test(text)) return text;
  const patch = "<style>html,body{min-height:100dvh;height:100%;margin:0;}body{display:flex;flex-direction:column;}main{flex:1;width:100%;max-width:none;}</style>";
  if (/<head[^>]*>/i.test(text)) return text.replace(/<head[^>]*>/i, (open) => `${open}${patch}`);
  return `<head>${patch}</head>${text}`;
}

export function isPlaceholderHtml(html) {
  return !String(html || "").trim() || String(html).includes("앱을 만들고 있어요");
}

export function capabilitiesFromHtml(html) {
  const text = String(html || "");
  return {
    needsMembers: /altsis\s*\.\s*members\s*\(/.test(text),
    needsAi: /altsis\s*\.\s*ai\s*\.\s*ask\s*\(/.test(text),
  };
}

export function applyMockEdit(html, message) {
  let next = String(html || "");
  const text = String(message || "");
  const color = /초록|녹색/.test(text)
    ? "#15803d"
    : /빨강|빨간/.test(text)
      ? "#c2410c"
      : /파랑|파란|파래/.test(text)
        ? "#1d4ed8"
        : "";
  if (color) {
    next = next.replace(/--accent:\s*#[0-9a-fA-F]{3,8}/, `--accent: ${color}`);
  }
  const titled = text.match(/제목(?:을|를)?\s*[「『"']([^」』"']{1,40})[」』"']/);
  if (titled) {
    const safe = escapeHtml(titled[1]);
    next = next.replace(/<h1>[^<]*<\/h1>/, `<h1>${safe}</h1>`);
    next = next.replace(/<title>[^<]*<\/title>/, `<title>${safe}</title>`);
  }
  const changes = [];
  if (color) changes.push("강조색을 바꿨습니다. 버튼과 제목 색이 함께 바뀝니다.");
  if (titled) changes.push(`제목을 「${titled[1]}」으로 바꿨습니다. 화면 맨 위 제목입니다.`);
  if (/체크|확인칸/.test(text)) {
    next = next.replace("</main>", "<label class=\"check\"><input type=\"checkbox\" /> 확인했습니다</label></main>");
    changes.push("화면 맨 아래에 확인 체크박스를 넣었습니다.");
  }
  if (!changes.length) {
    next = next.replace("</h1>", "</h1><p class=\"note\">방금 요청을 반영했습니다.</p>");
    changes.push("제목 바로 아래에 안내 한 줄을 더했습니다.");
  }
  return {
    html: next,
    changes,
    reply: changes.slice(0, 2).join(" "),
  };
}
