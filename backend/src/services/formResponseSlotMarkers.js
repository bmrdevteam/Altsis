/**
 * 기안문 칸 표시(<<<SLOT …>>>) 정리. services/formResponseSlots.js가 받은 글을 읽기 전에 쓴다.
 */

/**
 * 바깥 AI 앱이 표시를 바꿔 돌려준 칸 표시를 <<<SLOT …>>>·<<<END_SLOT>>> 꼴로 되돌린다. 앱 화면에서 복사하면 「<<<」가
 * 빠지거나(「SLOT 1.」) 굵게·제목·대괄호·&lt; 꼴이 된다. 이 줄을 칸 표시로 못 읽으면 답 전체가 한 칸(결재 표 옆 좁은 칸)에
 * 「SLOT 1.」 글자째 들어갔다(2026-12-22 AI 작업 요청 #DPNVR). 줄 하나가 칸 표시뿐일 때만 바꾼다.
 */
const LOOSE_OPEN_LINE = /^[ \t]*(?:[*#>\-[(<]|&lt;)*[ \t]*SLOT\b[ \t]*([^\n<>\]*]{0,40}?)[ \t]*(?:[.:)\]>*]|&gt;)*[ \t]*$/gim;
const LOOSE_CLOSE_LINE = /^[ \t]*(?:[*#>\-[(<]|&lt;)*[ \t]*\/?[ \t]*END_SLOT[ \t]*(?:[.:)\]>*]|&gt;)*[ \t]*$/gim;
const PROPER_LINE = /^[ \t]*<<<\s*(?:END_)?SLOT\b[^\n]*>>>[ \t]*$/i; // 제 꼴은 그대로 둔다(칸 이름의 괄호 보존)
export const looseSlotMarkers = (text) =>
  String(text || "")
    .replace(LOOSE_CLOSE_LINE, (line) => (PROPER_LINE.test(line) ? line : "<<<END_SLOT>>>"))
    .replace(LOOSE_OPEN_LINE, (line, label) => (PROPER_LINE.test(line) ? line : `<<<SLOT ${String(label || "").trim()}>>>`));
