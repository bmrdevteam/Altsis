/** 열린 문서의 스타일을 바꾸는 스킬 안내가 실리는 턴(turnNotes/notes.js, tools/lib/openDocument.js). */
import { TURN_NOTES } from "../turnNotes/notes.js";

test("스킬 도구가 없거나 학생이면 안내하지 않는다", () => {
  const note = TURN_NOTES.find(({ id }) => id === "restyle");
  const turn = (over) => ({ mode: "chat", ctx: { openDocument: { title: "주간 안내", content: "# 이번 주" } }, runnable: [{ name: "use_skill" }], ...over });
  expect(note.applies(turn())).toBe(true);
  expect(note.text(turn())).toContain("document-draft");
  expect(note.applies(turn({ runnable: [] }))).toBe(false);
  expect(note.applies(turn({ skillGate: { actor: { student: true } } }))).toBe(false);
});
