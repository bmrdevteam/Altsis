import { asksMoveBoards, loadMoveBoardsNote } from "../lib/moveBoards.js";
import { mustSayLines } from "../../core/counts.js";

const here = "a".repeat(24);
const boards = [
  { _id: here, name: "2학년 공지" },
  { _id: "b".repeat(24), name: "과학 수업" },
  { _id: "c".repeat(24), name: "교무실" },
];
const ctxOn = (boardId, list = boards) => ({ pageContext: { boardId }, deps: { loadWritableBoards: async () => list } });

describe("옮길 보드 후보를 턴 앞에 센다(#1261 28라운드)", () => {
  test("옮기기와 보드를 함께 말할 때만 옮기기 질문이다", () => {
    expect(asksMoveBoards("이 글을 다른 보드로 옮길 수 있는 곳만 알려 줘. 아직 옮기지는 말고")).toBe(true);
    expect(asksMoveBoards("다른 게시판으로 이동")).toBe(true);
    expect(asksMoveBoards("보드 글 보여 줘")).toBe(false);
    expect(asksMoveBoards("일정을 다음 주로 옮겨 줘")).toBe(false);
  });

  test("지금 보드는 빼고 수와 이름을 적는다", async () => {
    const note = await loadMoveBoardsNote(ctxOn(here), "옮길 수 있는 보드 후보만 알려 줘, 아직 옮기지는 말고");
    expect(note).toContain("2곳");
    expect(note).toContain("「과학 수업」");
    expect(note).toContain("「교무실」");
    expect(note).not.toContain("「2학년 공지」");
    expect(note).toContain("지금 보드는 후보로 대지 마세요");
  });

  test("쓸 수 있는 다른 보드가 없으면 0곳, 보드 이름은 대지 않는다", async () => {
    const note = await loadMoveBoardsNote(ctxOn(here, [boards[0]]), "다른 보드로 옮길 수 있어?");
    expect(note).toContain("0곳");
    expect(note).not.toContain("「2학년 공지」");
  });

  test("보드 화면이 아니거나 옮기기를 묻지 않거나 읽기가 실패하면 빈 문자열", async () => {
    expect(await loadMoveBoardsNote(ctxOn(""), "다른 보드로 옮길 곳")).toBe("");
    expect(await loadMoveBoardsNote(ctxOn(here), "보드 글 보여 줘")).toBe("");
    const broken = { pageContext: { boardId: here }, deps: { loadWritableBoards: async () => { throw new Error("x"); } } };
    expect(await loadMoveBoardsNote(broken, "다른 보드로 옮길 곳")).toBe("");
  });
});

describe("미리 센 후보는 답이 지킬 사실이다(#1261 30라운드)", () => {
  test("수와 이름을 answerFacts로 낸다", async () => {
    const { loadMoveBoards } = await import("../lib/moveBoards.js");
    const { mustSay } = await loadMoveBoards(ctxOn(here), "옮길 수 있는 보드 후보만 알려 줘");
    expect(mustSayLines(mustSay)).toEqual(["옮길 수 있는 보드: 2곳: 「과학 수업」, 「교무실」"]);
  });

  test("지금 보드까지 3곳으로 댄 답은 한 번 돌려보낸다", async () => {
    const { loadMoveBoards } = await import("../lib/moveBoards.js");
    const { factsLeftOut } = await import("../../core/answerFacts.js");
    const { mustSay } = await loadMoveBoards(ctxOn(here), "옮길 수 있는 보드 후보만 알려 줘");
    const wrong = "옮길 수 있는 보드는 3곳입니다: 「2학년 공지」, 「과학 수업」, 「교무실」.";
    expect(factsLeftOut(wrong, mustSayLines(mustSay))).toEqual(["옮길 수 있는 보드: 2곳: 「과학 수업」, 「교무실」"]);
    expect(factsLeftOut("옮길 수 있는 보드는 2곳입니다: 「과학 수업」, 「교무실」.", mustSayLines(mustSay))).toEqual([]);
  });

});
