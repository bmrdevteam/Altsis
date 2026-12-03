/**
 * 외부 에이전트용 스타터. 문서 생성 스크립트가 docs/alt-app/starter 로 다시 쓴다.
 */

export const STARTER_HTML = `<!DOCTYPE html>
<html lang="ko" data-theme="bmr" data-accent="yellow">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>메모</title>
</head>
<body>
<main class="page">
  <h1>메모</h1>
  <p class="lead">짧은 메모를 이 앱에 남깁니다.</p>
  <div class="stack">
    <form id="form" class="card">
      <label>메모<textarea id="note" rows="3"></textarea></label>
      <button class="btn btn-primary" type="submit">남기기</button>
    </form>
    <section class="card">
      <h2>남긴 메모</h2>
      <p class="empty" id="empty">아직 메모가 없습니다.</p>
      <ul id="list"></ul>
    </section>
  </div>
  <p class="toast" id="status" role="status"></p>
</main>
<script>
function boot(run) {
  if (!window.altsis) return setTimeout(function () { boot(run); }, 30);
  run().catch(function (error) {
    var status = document.getElementById("status");
    if (status) status.textContent = error && error.message ? error.message : "다시 시도해 주세요.";
  });
}
boot(async function () {
  var list = document.getElementById("list");
  function add(row) {
    if (!row || !row.data) return;
    var item = document.createElement("li");
    item.textContent = row.data.note || "";
    list.prepend(item);
    var empty = document.getElementById("empty");
    if (empty) empty.hidden = true;
  }
  document.getElementById("form").onsubmit = async function (event) {
    event.preventDefault();
    var created = await altsis.from("notes").insert({
      note: document.getElementById("note").value
    });
    add(created && created.record);
    event.target.reset();
  };
  var result = await altsis.from("notes").select();
  (result.records || []).forEach(add);
});
</script>
</body>
</html>
`;

export const STARTER_MANIFEST = {
  sdkVersion: "1",
  title: "메모",
  description: "짧은 메모를 남기는 예제입니다.",
  policyTemplate: "submission",
  collections: [
    {
      name: "notes",
      label: "메모",
      fields: [
        { key: "note", label: "메모", type: "string", required: false },
      ],
    },
  ],
};

export function starterManifestText() {
  return `${JSON.stringify(STARTER_MANIFEST, null, 2)}\n`;
}

export function starterMockSource(frontendSource) {
  const source = String(frontendSource || "");
  const needle = 'from "./altsis-app"';
  if (!source.includes(needle)) {
    throw new Error("목의 import를 찾지 못했습니다.");
  }
  return source.replace(needle, 'from "./sdk"');
}

export function renderStarterReadme() {
  return `# ALTSIS 앱 스타터

외부 코딩 도구가 학교 앱을 만들 때 쓰는 묶음입니다. \`backend/scripts/buildAltAppDocs.js\`가 규칙 원본에서 다시 씁니다. 이 폴더의 파일을 직접 고치지 마세요.

## 들어 있는 것

- \`AGENTS.md\`: 한글 규칙
- \`sdk.d.ts\`: \`window.altsis\` 타입
- \`index.html\`, \`altsis-app.json\`: 메모 예제와 기록 칸
- \`mockAltsis.ts\`: 스튜디오와 같은 브라우저 목. import만 \`./sdk\`입니다.

## 만들기

\`AGENTS.md\`를 읽고 HTML 한 파일로 화면을 만듭니다. 쓰는 기록 이름과 필드는 \`altsis-app.json\`의 \`collections\`에 적습니다. 새 서버나 빌드는 만들지 않습니다.

## 검사

저장소 루트에서 서버 없이 검사합니다.

\`\`\`
node backend/scripts/altsis-app-check.mjs docs/alt-app/starter
\`\`\`

HTML과 매니페스트를 따로 줄 수도 있습니다.

\`\`\`
node backend/scripts/altsis-app-check.mjs index.html altsis-app.json
\`\`\`

출력은 규칙 id, 줄 번호, 한글 설명, 고치는 말입니다. 막히는 문제가 있으면 종료 코드가 1입니다. 경고만 있으면 0입니다. \`--json\`은 같은 결과를 JSON으로 냅니다.

## 가져오기

\`index.html\`과 \`altsis-app.json\`을 zip 루트에 넣습니다. 로그인한 뒤 \`POST /api/alt-apps/{formId}/import-zip\`에 \`{ "zipBase64": "..." }\`를 보냅니다. JSON으로 넣을 때는 \`POST /api/alt-apps/{formId}/import\`에 \`{ "manifest": { ... }, "html": "..." }\`를 보냅니다. 가져온 뒤 게시하기 전에 스튜디오가 같은 규칙으로 다시 검사합니다.

브라우저에서만 보려면 \`mockAltsis.ts\`의 \`installMockAltsis()\`를 먼저 실행하고 \`index.html\`을 엽니다. 목은 메모리에만 저장하고 학교 서버에는 접속하지 않습니다.
`;
}
