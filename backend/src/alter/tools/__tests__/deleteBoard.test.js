/**
 * 보드 지우기(#1159 24R, 사용자 결정 「둘 다 카드로」): 카드에 함께 지워지는 글·활동·응답 수를 적고,
 * 누른 뒤에만 화면과 같은 컨트롤러(boards.remove)로 지운다. 사용자 말에 보드 지우기가 없으면 카드를 만들지 않는다.
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import deleteBoard, { liveIn } from "../defs/deleteBoard.tool.js";
import { asksBoardDelete, asksPurge, writeAskRefusal } from "../../routing/rules/writeAsk.js";

const BOARD = "b".repeat(24);
const boardRow = (extra = {}) => ({ _id: BOARD, name: "[피클 시험] 24R 보드", school: "s1", updatedAt: new Date("2026-12-16T01:00:00Z"), ...extra });

const setup = ({ board = boardRow(), loss = { posts: 3, forms: 2, responses: 7 } } = {}) => {
  const calls = [];
  const state = { board, loss, gone: false };
  const ctx = {
    user: { _id: "u1", academyId: "acad" },
    academyId: "acad",
    school: { _id: "s1" },
    pageContext: {},
    userMessage: "이 '[피클 시험] 24R 보드'를 글까지 포함해서 삭제해 줘.",
    deps: {
      loadManagedBoards: async () => (state.gone ? [] : [state.board]),
      countBoardLoss: async () => state.loss,
      findBoardById: async () => (state.gone ? null : state.board),
      boardControllers: {
        remove: async (req, res) => {
          calls.push(["remove", req.user._id, req.params]);
          state.gone = true;
          return res.status(200).send();
        },
      },
    },
  };
  return { ctx, calls, state };
};

describe("보드 지우기", () => {
  test("카드는 함께 지워지는 글·활동·응답 수를 위험 표시로 적고, 누르기 전에는 지우지 않는다", async () => {
    const { ctx, calls } = setup();
    const plan = await deleteBoard.propose(ctx, { board: "24R 보드" });
    expectCardSaid(plan, "delete_board");
    expect(plan.summary).toBe("「[피클 시험] 24R 보드」 보드를 지웁니다. 설명은 비어 있습니다. 글 3개와 활동 2개(응답 7건)가 함께 지워집니다. 되돌릴 수 없습니다.");
    expect(plan.card).toMatchObject({ danger: true, fields: expect.arrayContaining([expect.objectContaining({ label: "함께 지워지는 활동", value: "2개(응답 7건)" })]) });
    expect(plan.input).toEqual({ board: BOARD });
    expect(calls).toEqual([]);
    const done = await deleteBoard.commit(ctx, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["remove", "u1", { _id: BOARD }]]);
    expect(done.summary).toBe("「[피클 시험] 24R 보드」 보드를 지웠습니다(글 3개, 활동 2개, 응답 7건 포함).");
    expect(await deleteBoard.verify(ctx, plan.input, done)).toEqual({ ok: true });
  });

  test("저장된 설명을 답과 카드에 적는다(#1938 57R·61R: 「설명: 정보 없음」)", async () => {
    const { ctx } = setup({ board: boardRow({ description: "57R 보드·활동 통합 점검" }) });
    const plan = await deleteBoard.propose(ctx, { board: "24R 보드" });
    expect(plan.summary).toContain("설명: 「57R 보드·활동 통합 점검」");
    expect(plan.card.fields).toContainEqual({ label: "설명", value: "57R 보드·활동 통합 점검" });
  });

  test("이미 지운 글은 세지 않는다(#1914: 글 지우기는 isActive만 끈다)", () => {
    expect(liveIn({ _id: BOARD })).toEqual({ board: BOARD, isActive: { $ne: false } });
  });

  test("카드 뒤에 글·응답이 늘었으면 지우지 않고 멈춘다", async () => {
    const { ctx, calls, state } = setup();
    const plan = await deleteBoard.propose(ctx, {});
    state.loss = { posts: 4, forms: 2, responses: 7 };
    await expect(deleteBoard.commit(ctx, plan.input, { pin: plan.pin })).rejects.toThrow("카드를 만든 뒤");
    expect(calls).toEqual([]);
  });

  test("기본 보드와 관리하지 않는 보드는 카드를 만들지 않는다", async () => {
    const fixed = setup({ board: boardRow({ isDefault: true }) });
    expect((await deleteBoard.propose(fixed.ctx, {})).summary).toBe("「[피클 시험] 24R 보드」는 학교 기본 보드라 지울 수 없습니다(화면도 같음).");
    const none = setup();
    none.ctx.deps.loadManagedBoards = async () => [];
    expect((await deleteBoard.propose(none.ctx, {})).summary).toContain("지울 권한이 없습니다");
  });

  test("사용자 말에 보드 지우기가 없으면 카드 전에 돌려보낸다(글·댓글·구성원 지우기)", () => {
    expect(asksBoardDelete("이 보드 「[피클 시험] 14R 활동 보드」를 글·활동까지 모두 포함해 완전히 삭제해 줘.")).toBe(true);
    for (const said of ["보드에 있는 내 글을 지워 줘", "이 보드 구성원에서 홍길동을 지워 줘", "보드 댓글 지워"]) {
      expect(asksBoardDelete(said)).toBe(false);
      expect(writeAskRefusal(deleteBoard, said, { board: BOARD })).toMatchObject({ error: "NOT_ASKED" });
    }
    expect(writeAskRefusal(deleteBoard, "24R 보드 삭제해 줘", { board: BOARD })).toBeNull();
  });

  test("기록 항목 완전 삭제는 완전히·영구히·휴지통에서 지우라는 말에만", () => {
    const tool = { name: "manage_record_form" };
    expect(asksPurge("'[피클 시험] 30R 양식'을 휴지통에서 완전히 삭제해 줘")).toBe(true);
    expect(writeAskRefusal(tool, "독서 항목 지워 줘", { action: "purge", item: "독서" })).toMatchObject({ error: "NOT_ASKED" });
    expect(writeAskRefusal(tool, "독서 항목 지워 줘", { action: "archive", item: "독서" })).toBeNull();
    expect(writeAskRefusal(tool, "독서 항목 영구 삭제", { action: "purge", item: "독서" })).toBeNull();
  });
});
