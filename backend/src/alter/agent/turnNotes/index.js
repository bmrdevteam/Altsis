/**
 * 이번 턴 안내를 목록(notes.js) 순서대로 모은다(#875).
 * 결과 text는 프롬프트의 "이번 요청 안내"(Alter 코드가 정한 사실·기준)이고, applied는 붙은 노트의 id와 조건이다(사용자 글 없음).
 * data는 남이 쓴 글이 든 노트(notes.js의 data: true)다. 시스템 프롬프트에 넣지 않고 이번 말 앞 자료로 싣는다
 * (agent/turnData.js, core/untrusted.js). 시스템 프롬프트에는 Alter가 정한 글만 둔다.
 */
import { TURN_NOTES } from "./notes.js";

export { TURN_NOTES };

/**
 * @param {object} turn notes.js 머리말의 turn
 * @param {typeof TURN_NOTES} [notes]
 * @returns {{ text: string, data: string, applied: { id: string, when: string }[] }}
 */
export const buildTurnNotes = (turn, notes = TURN_NOTES) => {
  const parts = [];
  const data = [];
  const applied = [];
  for (const note of notes) {
    if (note.applies && !note.applies(turn)) continue;
    const text = note.text(turn);
    if (!text) continue;
    (note.data ? data : parts).push(text);
    applied.push({ id: note.id, when: note.when });
  }
  return { text: parts.join("\n"), data: data.join("\n\n"), applied };
};
