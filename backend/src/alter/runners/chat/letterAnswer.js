/**
 * 문서 스킬이 새로 쓴 문자·톡은 문서 카드가 아니라 답에 바로 보인다.
 * 네 줄짜리 톡과 어머니께 보낼 문자가 문서 카드로 나와, 카드를 열어 복사해야 했다(2026-12-31 vsA5 v22, #2847 155묶음).
 * 길이만으로 옮기지 않는다: 제목·표·빈칸이 있거나 문서 종류로 부르는 글은 카드로 둔다. 앞 문서를 고친 것도 카드다.
 */
import { paperKindOf } from "../../core/docSkeletons.js";
import { savesToDrive } from "../../core/driveSave.js";
import { namesDocumentKind } from "../../routing/rules/intent.js";

const LETTER_MAX = 500;
const DOC_WORD = "문서";
const BLANK = "(선생님이 채움)";
const SHAPED = /^\s*(?:#|\||[-*]\s|\d+[.)]\s)/m;

const isLetter = (draft, message) => {
  const { title = "", content = "", kind, writeMode, revises, earlier } = draft || {};
  const text = String(content).trim();
  return (
    kind === "document" && writeMode !== "refine" && !revises && !earlier?.length &&
    text.length > 0 && text.length <= LETTER_MAX && !SHAPED.test(text) && !text.includes(BLANK) &&
    !namesDocumentKind(title) && !paperKindOf(title) && !paperKindOf(message) && !message.includes(DOC_WORD) && !savesToDrive(message)
  );
};

/** @param {{ text?: string, draft?: object }} out 스킬의 결과 */
export const letterAnswer = (out, message) => {
  if (!isLetter(out?.draft, String(message || ""))) return out;
  const { title, content } = out.draft;
  const aside = String(out.text || "").split(/\n{2,}/).filter((part) => !part.trim().startsWith(`「${title}」`)).join("\n\n").trim();
  return { ...out, draft: null, text: [String(content).trim(), aside && `---\n\n${aside}`].filter(Boolean).join("\n\n") };
};
