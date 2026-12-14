/**
 * 이번 턴 안내를 목록(notes.js) 순서대로 모은다(#875).
 * 결과 text는 프롬프트의 "이번 요청 안내"이고, applied는 붙은 노트의 id와 조건이다(사용자 글 없음).
 */
import { TURN_NOTES } from "./notes.js";

export { TURN_NOTES };

/**
 * @param {object} turn notes.js 머리말의 turn
 * @param {typeof TURN_NOTES} [notes]
 * @returns {{ text: string, applied: { id: string, when: string }[] }}
 */
export const buildTurnNotes = (turn, notes = TURN_NOTES) => {
  const parts = [];
  const applied = [];
  for (const note of notes) {
    if (note.applies && !note.applies(turn)) continue;
    const text = note.text(turn);
    if (!text) continue;
    parts.push(text);
    applied.push({ id: note.id, when: note.when });
  }
  return { text: parts.join("\n"), applied };
};
