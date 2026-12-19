/**
 * 다음 턴 모델에게 넘길 기록 줄. 모델은 화면을 보지 못하므로, 초안 본문과 함께
 * 사용자가 지금 그 카드에서 무엇을 할 수 있는지 적는다. 이것이 없으면 "PDF로도 받을 수 있어?" 같은
 * 질문에 문서를 다시 써 버린다(2026-12-11 실측: 새 카드가 생기고 본문에 질문이 끼어듦).
 * 버튼 이름은 카드 메뉴 이름(DRAFT_CARD_LABEL)·DraftDestinationRow와 같게 둔다.
 */
import { DRAFT_CARD_LABEL as L } from "./draftCardActions";
import { webDocFromDraft } from "./webDoc";

const MENU = `⋯ 메뉴의 ${L.full}, ${L.copy}, ${L.pdf}`;
const CARD_ACTIONS: Record<string, string> = {
  document: `${MENU}, ${L.markdown}, 넣을 곳을 골라 이동해 채우기`,
  activity: `${MENU}, 넣을 곳을 골라 이동해 채우기`,
};

// 웹 문서 카드 버튼(WebDocCard 메뉴와 같은 이름).
const WEB_ACTIONS = "실행하기, 전체 화면, 코드 보기·복사, HTML 파일로 받기, 고쳐 달라고 하기";
// 머리 줄은 화면이 남긴 기록 표시다. 모델이 이 꼴을 흉내 내 제목·본문·답에 쓴 일이 있어(2026-12-19 시험 서버) 그러지 말라고 적는다.
// 서버 core/draftEdit.js(unmarkDoc)는 흉내 낸 줄을 떼어 낸다.
const NOT_TO_COPY = "이 대괄호 줄은 화면 기록이라 답·문서 제목·본문에 쓰지 않음, 고치려면 문서 도구를 다시 부름";

/** 가장 최근 초안 기록 줄의 길이 한도. 웹 문서는 HTML 전체를 넘겨야 고칠 수 있다(서버 AGENT_HISTORY_WEB_DRAFT_CHARS). */
export const DRAFT_HISTORY_CHARS = 12000;
export const WEB_DRAFT_HISTORY_CHARS = 20500;
export const draftHistoryChars = (line: string) => (line.startsWith("[작성한 웹 문서「") ? WEB_DRAFT_HISTORY_CHARS : DRAFT_HISTORY_CHARS);

/** 카드가 있는 초안의 기록 줄. 본문이 없으면 빈 문자열. */
export const draftBodyForHistory = (draft: unknown): string => {
  if (!draft || typeof draft !== "object") return "";
  const d = draft as { kind?: string; title?: string; content?: unknown; description?: unknown };
  const body =
    d.kind === "document" && typeof d.content === "string"
      ? d.content
      : d.kind === "activity" && typeof d.description === "string"
        ? d.description
        : "";
  if (!body.trim()) return "";
  // 웹 문서(앱·게임)는 그렇다고 적는다. 일반 문서처럼 적었더니 "체크표가 있어야지"에 모델이 앱을 두고
  // 마크다운 문서를 새로 썼다(2026-12-18). 서버 core/draftEdit.js가 이 머리 줄에서 웹 문서·판을 읽는다.
  if (d.kind === "document" && webDocFromDraft(d as { title?: string; content?: string; docType?: string })) {
    const version = Number((d as { version?: unknown }).version) || 1;
    const head = `[작성한 웹 문서「${String(d.title || "").trim()}」${version > 1 ? ` ${version}판` : ""}. 실행하는 HTML 앱. 사용자 화면의 카드에 있는 버튼: ${WEB_ACTIONS}. ${NOT_TO_COPY}]`;
    return `${head}\n${body.trim()}`;
  }
  const what = d.kind === "activity" ? "활동" : "문서";
  const actions = CARD_ACTIONS[d.kind || ""] || "";
  const head = `[작성한 ${what}「${String(d.title || "").trim()}」. 사용자 화면의 카드에 있는 버튼: ${actions}. ${NOT_TO_COPY}]`;
  return `${head}\n${body.trim()}`;
};
