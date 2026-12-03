/**
 * 앱 스튜디오 규칙의 단일 원본.
 * 한글 문서, 영어 시스템 프롬프트, 검사기 fix 문구가 여기서 나온다.
 */
import { LIMITS, SDK_VERSION } from "./altAppPolicy.js";
import { publicSdkSpec, renderSdkLines, renderSdkPrompt } from "./altAppSdkSpec.js";

export const RULES_VERSION = "2026-12-03";
export const SOFT_HTML_BYTES = 100 * 1024;
/** 이보다 긴 현재 화면은 자르지 않고 고치기를 거절한다. */
export const EDIT_INPUT_MAX_CHARS = 120000;

/**
 * level E 는 저장·게시를 막는다. W 는 경고만.
 * D2: field-undeclared 와 nav-escape 는 경고로 시작한다.
 * auto 는 모델 호출 없이 서버가 고친다.
 */
export const CHECK_RULES = [
  {
    id: "html-incomplete",
    level: "E",
    messageKo: "화면 출력이 끝까지 나오지 않았습니다.",
    fixKo: "기능을 줄이거나 META, HTML, <<<END>>>를 갖춰 </html>까지 다시 출력하세요.",
    messageEn: "The HTML output is incomplete.",
    fixEn: "Output <<<META>>>, <<<HTML>>>, and <<<END>>>, and close the document with </html>.",
  },
  {
    id: "size-hard",
    level: "E",
    messageKo: "HTML이 너무 큽니다.",
    fixKo: "불필요한 코드와 데이터를 지우세요.",
    messageEn: "The HTML is over the size limit.",
    fixEn: "Remove unused code and data.",
  },
  {
    id: "ext-resource",
    level: "E",
    messageKo: "외부 스크립트나 외부 주소의 자료는 사용할 수 없습니다.",
    fixKo: "라이브러리는 data-libs에 적고, 이미지는 altsis.storage.getUrl(fileId)을 쓰세요.",
    messageEn: "External scripts and http(s) resources are not allowed.",
    fixEn: "Declare libraries with data-libs and load images with altsis.storage.getUrl(fileId).",
  },
  {
    id: "net-call",
    level: "E",
    messageKo: "앱이 직접 인터넷에 접속할 수 없습니다.",
    fixKo: "외부 자료는 altsis.api.fetch(\"weather\"|\"air\"|\"holidays\")만 쓰세요.",
    messageEn: "The app cannot open its own network calls.",
    fixEn: "Use only altsis.api.fetch(\"weather\"|\"air\"|\"holidays\").",
  },
  {
    id: "nav-escape",
    level: "W",
    messageKo: "화면 밖으로 이동하는 코드가 있습니다.",
    fixKo: "이동은 같은 문서 안의 탭이나 섹션 전환으로 바꾸세요.",
    messageEn: "The page navigates away from itself.",
    fixEn: "Switch tabs or sections inside the same document.",
  },
  {
    id: "browser-storage",
    level: "E",
    messageKo: "브라우저 저장소는 이 앱에서 동작하지 않습니다.",
    fixKo: "저장은 altsis.from(이름).insert 또는 update를 쓰세요. 화면 상태는 메모리에 두세요.",
    messageEn: "Browser storage throws in this sandbox.",
    fixEn: "Persist with altsis.from(name).insert or update. Keep UI state in memory.",
  },
  {
    id: "secret-literal",
    level: "E",
    messageKo: "코드에 비밀 값으로 보이는 문자열이 있습니다.",
    fixKo: "키, 토큰, 비밀번호, 데이터베이스 주소를 지우세요.",
    messageEn: "The page contains a secret-like literal.",
    fixEn: "Remove keys, tokens, passwords, and database URLs.",
  },
  {
    id: "sdk-unknown",
    level: "E",
    messageKo: "altsis에 없는 함수를 쓰고 있습니다.",
    fixKo: "규칙서의 SDK 목록에 있는 함수만 쓰세요.",
    messageEn: "That altsis call is not in the SDK.",
    fixEn: "Use only calls from the SDK list.",
  },
  {
    id: "collection-undeclared",
    level: "E",
    messageKo: "선언하지 않은 기록 칸을 쓰고 있습니다.",
    fixKo: "쓰는 기록 이름을 META dataNeeds에 추가하세요.",
    messageEn: "The page uses a collection that is not in dataNeeds.",
    fixEn: "Add the collection name to META dataNeeds.",
  },
  {
    id: "field-undeclared",
    level: "W",
    messageKo: "선언하지 않은 필드를 저장하려고 합니다.",
    fixKo: "필드를 dataNeeds에 추가하거나 그 키를 지우세요. 적지 않은 필드는 저장되지 않습니다.",
    messageEn: "insert or update writes a field that is not declared.",
    fixEn: "Add the field to dataNeeds or remove the key. Undeclared fields are dropped.",
  },
  {
    id: "sdk-bracket",
    level: "W",
    messageKo: "altsis[\"이름\"] 형태는 선언이 빠질 수 있습니다.",
    fixKo: "altsis.이름() 형태로 쓰세요.",
    messageEn: "Bracket calls are easy to miss when declaring capabilities.",
    fixEn: "Call altsis.name() with dot access.",
  },
  {
    id: "capability-undeclared",
    level: "auto",
    auto: true,
    messageKo: "화면에 쓴 기능을 태그에 적습니다.",
    fixKo: "data-libs, data-permissions, data-providers를 사용 코드에서 채웁니다.",
    messageEn: "Used libraries or permissions were missing from the html tag.",
    fixEn: "The server writes data-libs, data-permissions, and data-providers from the code.",
  },
  {
    id: "capability-members-ai",
    level: "auto",
    auto: true,
    messageKo: "멤버·AI 사용을 앱 설정에 반영합니다.",
    fixKo: "needsMembers와 needsAi를 사용 코드에서 켭니다.",
    messageEn: "members() or ai.ask() was not reflected on the app.",
    fixEn: "The server sets needsMembers and needsAi from the code.",
  },
];

const LINES = [
  {
    section: "output",
    doc: true,
    prompt: true,
    ko: "META(JSON) → HTML → 끝 표시(<<<END>>>). 셋을 모두 냅니다. HTML은 </html>로 끝냅니다.",
    en: "Output <<<META>>> JSON, then <<<HTML>>>, then <<<END>>>. The HTML document must end with </html>.",
  },
  {
    section: "output",
    doc: true,
    prompt: true,
    ko: "고치기(edit)는 요청한 부분만 바꾸고 나머지는 그대로 둡니다. 전체를 다시 출력합니다.",
    en: "On an edit, change only what was asked, keep the rest, and output the whole document again.",
  },
  {
    section: "output",
    doc: true,
    prompt: true,
    ko: "출력 전에 아래 확인 목록을 스스로 한 번 읽습니다.",
    en: "Read the finish checklist once before you output.",
  },
  {
    section: "must",
    doc: true,
    prompt: true,
    ko: "`<html lang=\"ko\" data-theme data-accent data-libs data-permissions data-providers>`에 쓰는 것을 모두 적습니다. 테마를 정하지 않았으면 data-theme=\"bmr\"이고, accent는 yellow, cyan, coral, green, purple 중 앱에 맞는 값입니다.",
    en: "Put everything you use on `<html lang=\"ko\" data-theme data-accent data-libs data-permissions data-providers>`. If the teacher did not name a theme, use data-theme=\"bmr\" and an accent of yellow, cyan, coral, green, or purple.",
  },
  {
    section: "must",
    doc: true,
    prompt: true,
    ko: "쓰는 기록 이름과 모든 필드를 META dataNeeds에 적습니다. 적지 않은 필드는 저장되지 않습니다.",
    en: "List every collection and every field you write in META dataNeeds. Undeclared fields are not saved.",
  },
  {
    section: "must",
    doc: true,
    prompt: true,
    ko: "화면은 모바일 먼저, min-height:100dvh입니다. 빈 화면(.empty), 불러오는 중(.skeleton), 오류(#status.toast)를 모두 그립니다.",
    en: "Mobile first, min-height:100dvh. Draw an empty state (.empty), a loading line (.skeleton), and errors in #status.toast.",
  },
  {
    section: "must",
    doc: true,
    prompt: true,
    ko: "모양은 플랫폼 클래스만 씁니다. page stack card lead muted btn btn-primary btn-secondary btn-danger badge empty toast skeleton tabs row. 860px부터 .stack은 두 열이 될 수 있습니다. 좁은 max-width로 고정하지 않습니다.",
    en: "Use only these classes: page, stack, card, lead, muted, btn, btn-primary, btn-secondary, btn-danger, badge, empty, toast, skeleton, tabs, row. From 860px, .stack may be two columns. Do not lock a small max-width.",
  },
  {
    section: "must",
    doc: true,
    prompt: true,
    ko: "플랫폼 스타일(id=\"bmr-ui\")을 다시 만들지 않습니다. 색은 임의로 쓰지 않습니다.",
    en: "The platform injects stylesheet id bmr-ui. Do not write a new design system and do not use ad-hoc colors.",
  },
  {
    section: "must",
    doc: true,
    prompt: true,
    ko: "아이콘은 `<i data-lucide=\"…\">`입니다. 이모지는 쓰지 않습니다.",
    en: "Icons are `<i data-lucide=\"name\"></i>`. Do not use emoji.",
  },
  {
    section: "must",
    doc: true,
    prompt: true,
    ko: "데이터 이름은 소문자 snake입니다. 필드 타입은 string, number, boolean, date, file, relation입니다.",
    en: "Collection names are lowercase snake_case. Field types are string, number, boolean, date, file, relation.",
  },
  {
    section: "must",
    doc: true,
    prompt: true,
    ko: "라이브러리는 data-libs로만 넣습니다. icons, chart, three는 필요할 때, confetti, katex, highlight, leaflet은 꼭 필요할 때만 씁니다.",
    en: "The platform injects libraries from data-libs. Use icons, chart, and three when needed. Use confetti, katex, highlight, and leaflet only when the app needs them.",
  },
  {
    section: "must",
    doc: true,
    prompt: true,
    ko: "기록을 요약하면 canvas에 new Chart를 쓰고 data-libs에 chart를 넣습니다. 기록이 없으면 \"아직 기록이 없어요\"만 보이고 빈 차트는 그리지 않습니다.",
    en: "If the app summarizes records, draw new Chart on a canvas and include chart in data-libs. If there are no records, show the text 아직 기록이 없어요 and do not draw an empty chart.",
  },
  {
    section: "must",
    doc: true,
    prompt: true,
    ko: "날짜는 YYYY.MM.DD 글자 칸으로 보여 줍니다. input type=date는 쓰지 않습니다.",
    en: "Show every date as YYYY.MM.DD in a text field with that placeholder. Do not use input type=date.",
  },
  {
    section: "must",
    doc: true,
    prompt: true,
    ko: "학생에게 보이는 글은 한국어입니다. 입체 화면을 요청하면 THREE를 쓰고 data-libs에 three를 넣습니다.",
    en: "Write the page in Korean for students. If the teacher asks for 3D, use THREE and include three in data-libs.",
  },
  {
    section: "never",
    doc: true,
    prompt: true,
    ko: "`fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `import()`, `<iframe>`, `<form action>`, `location` 대입, `window.open`, `<meta refresh>`. 외부 자료는 `altsis.api.fetch(\"weather\"|\"air\"|\"holidays\")`만.",
    en: "No fetch, XMLHttpRequest, WebSocket, EventSource, sendBeacon, import(), iframe, form action, location assignment, window.open, or meta refresh. External data is only altsis.api.fetch(\"weather\"|\"air\"|\"holidays\").",
  },
  {
    section: "never",
    doc: true,
    prompt: true,
    ko: "외부 주소의 스크립트·CSS·글꼴·이미지(`https://…`). 이미지는 `altsis.storage.getUrl(fileId)`.",
    en: "No external script, CSS, font, or image URLs (https://). Images use altsis.storage.getUrl(fileId).",
  },
  {
    section: "never",
    doc: true,
    prompt: true,
    ko: "`localStorage`, `sessionStorage`, `document.cookie`, `indexedDB`, `caches`, `navigator.serviceWorker`. 저장은 `altsis.from(이름).insert` 또는 `update`. 화면 상태는 메모리에 둡니다.",
    en: "No localStorage, sessionStorage, document.cookie, indexedDB, caches, or navigator.serviceWorker. Persist with altsis.from(name).insert or update. Keep UI state in memory.",
  },
  {
    section: "never",
    doc: true,
    prompt: true,
    ko: "로그인·로그아웃·사용자 식별을 직접 만들기. 사용자는 `altsis.auth.getUser()`와 `altsis.context()`.",
    en: "Do not build login, logout, or your own identity. The user is altsis.auth.getUser() and altsis.context().",
  },
  {
    section: "never",
    doc: true,
    prompt: true,
    ko: "비밀 값(키·토큰·비밀번호·DB 주소)을 코드나 주석에 쓰기.",
    en: "Do not write secrets (keys, tokens, passwords, database URLs) in code or comments.",
  },
  {
    section: "never",
    doc: true,
    prompt: true,
    ko: "학생의 주민번호·전화번호·집 주소·계좌 칸을 만들기. 필요하면 요청한 사람에게 먼저 묻습니다.",
    en: "Do not add fields for a resident id, phone number, home address, or bank account. Ask the teacher first.",
  },
  {
    section: "never",
    doc: true,
    prompt: true,
    ko: "`altsis.` 아래 없는 함수. members()는 이름과 역할만, ai.ask()는 본인 기록만 봅니다.",
    en: "Do not call an altsis function that is not in the SDK list. members() returns name and role only. ai.ask() reads only the caller's own records.",
  },
  {
    section: "check",
    doc: true,
    prompt: true,
    ko: "쓴 `altsis.from(\"x\")` 이름이 모두 dataNeeds에 있고, insert/update에 쓴 키가 모두 필드에 있는가.",
    en: "Every altsis.from(\"x\") name is in dataNeeds, and every insert/update key is a declared field.",
  },
  {
    section: "check",
    doc: true,
    prompt: true,
    ko: "`members()`는 capabilities에 \"members\", `ai.ask()`는 \"ai\"를 적었는가.",
    en: "members() is listed in capabilities as \"members\", and ai.ask() as \"ai\".",
  },
  {
    section: "check",
    doc: true,
    prompt: true,
    ko: "위 금지 목록에 걸리는 코드가 없는가.",
    en: "None of the Never list appears in the page.",
  },
  {
    section: "prompt",
    doc: false,
    prompt: true,
    ko: "",
    en: "Return suggestions: three short Korean edit requests that fit THIS app.",
  },
  {
    section: "prompt",
    doc: false,
    prompt: true,
    ko: "",
    en: "On an edit, return changes: one or two short Korean sentences saying what changed and where on the screen.",
  },
];

function formatBytes(bytes) {
  if (bytes % (1024 * 1024) === 0) return `${bytes / (1024 * 1024)}MB`;
  if (bytes % 1024 === 0) return `${bytes / 1024}KB`;
  return String(bytes);
}

export function limitSummary(language) {
  const html = formatBytes(LIMITS.htmlBytes);
  const soft = formatBytes(SOFT_HTML_BYTES);
  const record = formatBytes(LIMITS.recordBytes);
  const file = formatBytes(LIMITS.fileBytes);
  if (language === "ko") {
    return `HTML ${html}(권장 ${soft} 이하), 기록 종류 ${LIMITS.collections}개, 필드 ${LIMITS.fields}개, 기록 1건 ${record}, 목록 한 번에 최대 ${LIMITS.pageSize}건, 앱당 기록 ${LIMITS.recordsPerApp.toLocaleString("en-US")}건, 파일 ${file}·${LIMITS.assetsPerApp}개. 고치기 입력이 ${EDIT_INPUT_MAX_CHARS.toLocaleString("en-US")}자를 넘으면 자르지 않고 거절합니다.`;
  }
  return `HTML ${html} (prefer under ${soft}), ${LIMITS.collections} collections, ${LIMITS.fields} fields, ${record} per record, ${LIMITS.pageSize} rows per select, ${LIMITS.recordsPerApp} records per app, files ${file} and ${LIMITS.assetsPerApp} each. If the current page is over ${EDIT_INPUT_MAX_CHARS} characters, refuse the edit instead of cutting it.`;
}

function sectionLines(section, language, { doc = false, prompt = false } = {}) {
  return LINES
    .filter((line) => line.section === section && ((doc && line.doc) || (prompt && line.prompt)))
    .map((line) => (language === "ko" ? line.ko : line.en))
    .filter(Boolean);
}

function bullet(lines) {
  return lines.map((line) => `- ${line}`).join("\n");
}

export function ruleById(id) {
  return CHECK_RULES.find((rule) => rule.id === id) || null;
}

export function rulesByLevel(level) {
  return CHECK_RULES.filter((rule) => rule.level === level && !rule.auto);
}

function ruleList(level) {
  return rulesByLevel(level).map((rule) => rule.id).join(", ");
}

export function renderAgentsMd() {
  const sdk = renderSdkLines("ko").join("\n");
  return `# ALTSIS 웹앱 규칙 (Alter)

이 문서는 \`backend/src/services/altAppRules.js\`에서 생성됩니다. 규칙 버전 ${RULES_VERSION}. 직접 고치지 마세요.

보드 활동 안에서 도는 **HTML 한 파일** 앱입니다. 새 프로젝트·빌드·외부 서버를 만들지 않습니다.
데이터·파일·사용자·AI는 \`window.altsis\`로만 다룹니다. 예제 화면은 새 데이터베이스를 만들지 않습니다. 기록과 파일은 그 앱의 저장소에만 둡니다.
화면을 다시 저장해도 기록과 파일은 앱에 남고, 게시 전까지 학생에게 초안이 보이지 않습니다.

## 출력 순서
${bullet(sectionLines("output", "ko", { doc: true }))}

## 반드시
${bullet(sectionLines("must", "ko", { doc: true }))}

## 금지
${bullet(sectionLines("never", "ko", { doc: true }))}

## SDK (이 목록에 있는 것만)
${sdk}

## 한도
- ${limitSummary("ko")}

## 끝내기 전 확인
${bullet(sectionLines("check", "ko", { doc: true }))}

## 검사
- 저장과 게시를 막습니다: ${ruleList("E")}.
- 경고만 하고 저장·게시는 됩니다: ${ruleList("W")}. \`// altsis-allow: 이유\`는 경고에만 통합니다.
- 멤버·라이브러리·권한·외부 자료 선언은 서버가 사용 코드를 보고 채웁니다.
- 검사기는 실수를 잡는 도구입니다. 격리는 iframe sandbox와 CSP가 맡습니다.
- 로컬 미리보기는 \`frontend/src/pages/boards/altBoard/altApp/mockAltsis.ts\`의 \`installMockAltsis()\`를 사용합니다.
`;
}

export const ALT_APP_AGENT_RULES = renderAgentsMd();

export function buildAlterSystem(message) {
  const promptOnly = sectionLines("prompt", "en", { prompt: true })
    .map((line) => `- ${line}`)
    .join("\n");
  return [
    "You are Alter, a school app builder. Output one single-file HTML app. The teacher does not hand-edit a project.",
    "Data, files, the user, and AI go through window.altsis only. Do not create another file, a build, or an external server.",
    "",
    "Output:",
    bullet(sectionLines("output", "en", { prompt: true })),
    promptOnly,
    "",
    "Must:",
    bullet(sectionLines("must", "en", { prompt: true })),
    "",
    "Never:",
    bullet(sectionLines("never", "en", { prompt: true })),
    "",
    "SDK (only these calls):",
    renderSdkPrompt(message),
    "",
    "Limits:",
    `- ${limitSummary("en")}`,
    "",
    "Before you finish:",
    bullet(sectionLines("check", "en", { prompt: true })),
  ].join("\n");
}

export function buildRulesPayload() {
  return {
    sdkVersion: SDK_VERSION,
    rulesVersion: RULES_VERSION,
    rules: ALT_APP_AGENT_RULES,
    sdk: publicSdkSpec(),
    limits: {
      htmlBytes: LIMITS.htmlBytes,
      softHtmlBytes: SOFT_HTML_BYTES,
      editInputMaxChars: EDIT_INPUT_MAX_CHARS,
      collections: LIMITS.collections,
      fields: LIMITS.fields,
      recordBytes: LIMITS.recordBytes,
      pageSize: LIMITS.pageSize,
      recordsPerApp: LIMITS.recordsPerApp,
      fileBytes: LIMITS.fileBytes,
      assetsPerApp: LIMITS.assetsPerApp,
    },
    blocking: rulesByLevel("E").map((rule) => rule.id),
    warnings: rulesByLevel("W").map((rule) => rule.id),
    autofix: CHECK_RULES.filter((rule) => rule.auto).map((rule) => rule.id),
  };
}
