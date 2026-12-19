/**
 * 작업 전에 고른 「내 AI에 맡기기」 턴: 모델을 부르지 않고 요청 재료만 남긴다. 요청함이 꺼져 있거나 학생이면 맡기지 않고,
 * 보드 활동은 연 보드가 있어야 한다.
 */
import { directHandoffTurn, NEED_BOARD_TEXT, OFF_TEXT } from "../../src/services/alterInboxDirect.js";

const base = { academyId: "a1", user: { _id: "u1" }, seasonId: "s1", message: "체험학습 안내문", history: [] };
const open = { isStudent: async () => false, inboxOpen: async () => true };

describe("directHandoffTurn", () => {
  test("document: no draft, handoff with the request", async () => {
    const out = await directHandoffTurn({ ...base, kind: "document" }, open);
    expect(out.draft).toBeNull();
    expect(out.confirmation).toBeNull();
    expect(out.handoff).toEqual({ tool: "write_document", kind: "document", args: { title: "", board: "" }, request: "체험학습 안내문", direct: true });
    expect(out.text).toContain("요청함에 넣기");
  });

  test("activity takes the open board's name", async () => {
    const findBoard = async ({ boardId }) => (boardId === "b1" ? { _id: "b1", name: "2학년 과학" } : null);
    const out = await directHandoffTurn({ ...base, kind: "activity", context: { boardId: "b1" } }, { ...open, findBoard });
    expect(out.handoff.args.board).toBe("2학년 과학");
    expect(out.handoff.tool).toBe("create_activity");
    const none = await directHandoffTurn({ ...base, kind: "activity", context: {} }, { ...open, findBoard });
    expect(none.handoff).toBeUndefined();
    expect(none.text).toBe(NEED_BOARD_TEXT);
  });

  test("inbox off or a student: nothing handed off", async () => {
    const off = await directHandoffTurn({ ...base, kind: "document" }, { isStudent: async () => false, inboxOpen: async () => false });
    expect(off.text).toBe(OFF_TEXT);
    expect(off.handoff).toBeUndefined();
    let asked = null;
    await directHandoffTurn({ ...base, kind: "document" }, { isStudent: async () => true, inboxOpen: async (a, u, opts) => { asked = opts; return false; } });
    expect(asked).toEqual({ student: true });
  });

  test("attachments are named as not carried; unknown kind refused", async () => {
    const out = await directHandoffTurn({ ...base, kind: "document", context: { attachments: [{ name: "a.pdf" }] } }, open);
    expect(out.text).toContain("첨부한 파일은 요청에 실리지 않아요");
    const bad = await directHandoffTurn({ ...base, kind: "post" }, open);
    expect(bad.handoff).toBeUndefined();
  });
});
