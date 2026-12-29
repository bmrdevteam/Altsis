import { preloadTurn } from "../preload.js";
import { mustSayLines, stated } from "../../core/counts.js";

const here = "a".repeat(24);
const boards = [
  { _id: here, name: "2학년 공지" },
  { _id: "b".repeat(24), name: "과학 수업" },
  { _id: "c".repeat(24), name: "교무실" },
];
const ctxOn = (boardId, list = boards) => ({ pageContext: { boardId }, deps: { loadWritableBoards: async () => list } });

describe("미리 센 옮길 보드는 답이 지킬 사실이다(#1261 30라운드)", () => {
  test("턴 준비가 보드 주소 사실과 함께 seed.facts로 넘긴다", async () => {
    const out = await preloadTurn({
      ctx: ctxOn(here),
      input: {
        message: "다른 보드로 옮길 수 있는 보드 후보만",
        memory: "", schoolNote: "", dateEventsNote: "", senderNote: "", courseProgressNote: "",
        boardAddressSeed: null, aiUsageNote: "", otherSchoolNote: "",
      },
    });
    expect(out.moveBoardsNote).toContain("2곳");
    expect(mustSayLines(out.seed.mustSay)).toEqual(["옮길 수 있는 보드: 2곳: 「과학 수업」, 「교무실」"]);
    expect(out.seed.links).toEqual([]);
  });
});
