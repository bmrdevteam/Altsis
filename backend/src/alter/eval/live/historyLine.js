/**
 * 측정의 여러 턴 문제가 다음 턴에 넘기는 Alter 답 기록. 화면(frontend alterUi/historyForSkill.ts·draftHistory.ts)이
 * 보내는 꼴과 같게 만든다: 답 글 뒤에 빈 줄, 초안 머리 줄("[작성한 (웹 )문서「제목」 n판. …]")과 본문.
 *
 * 왜: 측정은 답 글만 넘겨서, 앞 턴에 만든 웹 앱을 고치는 후속 요청을 재현하지 못했다(2026-12-19 성경 읽기 앱).
 * 화면 문구가 바뀌면 여기도 바꾼다(__tests__/historyLine.test.js가 화면 파일과 견준다).
 */
const L = { full: "전체 내용 보기", copy: "내용 복사", pdf: "PDF로 받기", markdown: "마크다운으로 받기" };
const MENU = `⋯ 메뉴의 ${L.full}, ${L.copy}, ${L.pdf}`;
const CARD_ACTIONS = {
  document: `${MENU}, ${L.markdown}, 넣을 곳을 골라 이동해 채우기`,
  activity: `${MENU}, 넣을 곳을 골라 이동해 채우기`,
};
export const WEB_ACTIONS = "실행하기, 전체 화면, 코드 보기·복사, HTML 파일로 받기, 고쳐 달라고 하기";
export const NOT_TO_COPY = "이 대괄호 줄은 화면 기록이라 답·문서 제목·본문에 쓰지 않음, 고치려면 문서 도구를 다시 부름";
const DRAFT_HISTORY_CHARS = 12000;

const clip = (text, max) => (text.length <= max ? text : `${text.slice(0, Math.max(0, max - 1))}…`);

/** 초안 기록 줄(화면 draftBodyForHistory와 같은 꼴). 본문이 없으면 "". */
export const draftHistoryLine = (draft) => [draft, ...(draft?.earlier || [])].map(oneLine).filter(Boolean).join("\n\n");
const oneLine = (draft) => {
  if (!draft || typeof draft !== "object") return "";
  const body = draft.kind === "document" && typeof draft.content === "string" ? draft.content : draft.kind === "activity" && typeof draft.description === "string" ? draft.description : "";
  if (!body.trim()) return "";
  const title = String(draft.title || "").trim();
  // 웹 앱은 머리 줄만(HTML은 서버가 대화에서 읽어 턴 자료로 싣는다, core/webApp.js).
  if (draft.kind === "document" && (draft.docType === "web" || body.trim().startsWith("<"))) {
    const version = Number(draft.version) || 1;
    return `[작성한 웹 문서「${title}」${version > 1 ? ` ${version}판` : ""}. 실행하는 HTML 앱. 사용자 화면의 카드에 있는 버튼: ${WEB_ACTIONS}. 코드는 이번 턴 자료에 따로 실림. ${NOT_TO_COPY}]`;
  }
  const what = draft.kind === "activity" ? "활동" : "문서";
  return `[작성한 ${what}「${title}」. 사용자 화면의 카드에 있는 버튼: ${CARD_ACTIONS[draft.kind] || ""}. ${NOT_TO_COPY}]\n${body.trim()}`;
};

/** 되묻기 카드가 보인 보기 한 줄(화면 alterUi/askCard.ts askHistoryLine과 같은 꼴). 계획 카드의 「진행(ref 도구)」도 이 줄로 넘어간다. */
export const askHistoryLine = (ask) => {
  const options = Array.isArray(ask?.options) ? ask.options : [];
  if (!options.length) return "";
  return `[보인 보기] ${options.map((o) => (o?.ref ? `${o.label}(ref ${o.ref})` : o?.label)).join(" / ")}`;
};

/** 다음 턴에 넘길 Alter 답 한 줄. 가장 최근 초안이므로 화면처럼 긴 한도로 자른다. */
export const assistantHistory = (done) => {
  const answer = String(done?.message ?? done?.text ?? "") || String(done?.confirmation?.summary || "");
  const line = draftHistoryLine(done?.draft);
  const shown = askHistoryLine(done?.ask);
  const body = line ? `${answer}\n\n${clip(line, DRAFT_HISTORY_CHARS)}`.trim() : answer;
  return shown ? `${body}\n${shown}`.trim() : body;
};
