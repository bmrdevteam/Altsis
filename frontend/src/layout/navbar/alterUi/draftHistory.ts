/**
 * 다음 턴 모델에게 넘길 기록 줄. 모델은 화면을 보지 못하므로, 초안 본문과 함께
 * 사용자가 지금 그 카드에서 무엇을 할 수 있는지 적는다. 이것이 없으면 "PDF로도 받을 수 있어?" 같은
 * 질문에 문서를 다시 써 버린다(2026-12-11 실측: 새 카드가 생기고 본문에 질문이 끼어듦).
 * 버튼 이름은 카드 메뉴 이름(DRAFT_CARD_LABEL)·DraftDestinationRow와 같게 둔다.
 */
import { DRAFT_CARD_LABEL as L } from "./draftCardActions";

const MENU = `⋯ 메뉴의 ${L.full}, ${L.copy}, ${L.pdf}`;
const CARD_ACTIONS: Record<string, string> = {
  document: `${MENU}, ${L.markdown}, 넣을 곳을 골라 이동해 채우기`,
  activity: `${MENU}, 넣을 곳을 골라 이동해 채우기`,
};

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
  const what = d.kind === "activity" ? "활동" : "문서";
  const actions = CARD_ACTIONS[d.kind || ""] || "";
  const head = `[작성한 ${what}「${String(d.title || "").trim()}」. 사용자 화면의 카드에 있는 버튼: ${actions}]`;
  return `${head}\n${body.trim()}`;
};
