/**
 * 보드 목록 범위(#1189): Alter가 세는 보드는 보드 목록 화면과 같다. 관리자가 주소로만 여는 보드(구성원이 아닌 남의 보드),
 * 다른 학기 보드는 목록에 없다. 보드 고르기 후보는 지금 연 보드를 맨 앞에 두고 목록 밖 보드는 내밀지 않는다.
 */
import mongoose from "mongoose";
import { Board, Season } from "../../../models/index.js";
import { canManageBoard } from "../../../services/boards.js";
import { listBoardsOnScreen } from "../../../services/boardList.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../eval/mongo.js";
import { isOffList, loadManageableBoards, moveChoices, pickBoard } from "../lib/boardTargets.js";
import { mustSayLines, stated } from "../../core/counts.js";

const oid = () => new mongoose.Types.ObjectId();
const schoolId = oid();
const season1 = oid();
const season2 = oid();
const admin = { _id: oid(), userId: "adm", userName: "관리자", auth: "admin", schools: [] };
const other = oid();
const school = { _id: schoolId, schoolId: "BL1", schoolName: "목록학교" };
let dev;
let muse;

const board = (name, extra = {}) =>
  Board(EVAL_ACADEMY).create({ school: schoolId, schoolId: "BL1", schoolName: "목록학교", name, slug: `bl-${name.length}-${Math.random()}`, ...extra });

beforeAll(async () => {
  await startEvalMongo();
  await Season(EVAL_ACADEMY).create([
    { _id: season1, school: schoolId, schoolId: "BL1", schoolName: "목록학교", year: "2026학년도", term: "2" },
    { _id: season2, school: schoolId, schoolId: "BL1", schoolName: "목록학교", year: "2026학년도", term: "1" },
  ]);
  dev = await board("개발팀", { creator: admin._id });
  muse = await board("[Muse 시험] 비공개 보드", { creator: other });
  await board("지난 학기 보드", { creator: admin._id, scope: "season", season: season2 });
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe("보드 목록 범위(#1189)", () => {
  test("목록은 화면과 같다: 관리자도 구성원이 아닌 남의 보드와 다른 학기 보드는 세지 않는다", async () => {
    const listed = await listBoardsOnScreen({ academyId: EVAL_ACADEMY, school, user: admin, seasonId: season1, lean: true });
    expect(listed.map((row) => row.name)).toEqual(["개발팀"]);
  });

  const ctx = (pageContext = {}) => ({ academyId: EVAL_ACADEMY, school, seasonId: String(season1), user: admin, pageContext });

  test("고르기 후보에는 목록 밖 보드를 내밀지 않지만, 이름으로 짚으면 고를 수 있다", async () => {
    const boards = await loadManageableBoards(ctx(), { check: canManageBoard });
    expect(boards.map((row) => row.name)).toEqual(["개발팀", "[Muse 시험] 비공개 보드"]);
    expect(isOffList(boards[1])).toBe(true);
    // 후보는 목록에 있는 보드만이다. 모델이 넣은 이름이 없고 남은 후보가 하나면 보기 하나로 되묻지 않고 그 보드를 고른다
    // (2026-12-16 기준선 8회차 activity-parent-survey: ask_user가 거절되고 멈춤, lib/boardTargets.js pickBoard). 카드가 보드 이름을 보인다.
    expect(pickBoard(boards, "없는 이름").board.name).toBe("개발팀");
    expect(pickBoard(boards, "Muse").board.name).toBe("[Muse 시험] 비공개 보드");
  });

  test("말에 맞는 보드가 여럿인데 모두 목록 밖이면 그 이름들을 내밀지 않고 말한 보드가 없다고 한다(#2941)", async () => {
    const hidden = await board("[Muse 시험] 게시판", { creator: other });
    const boards = await loadManageableBoards(ctx(), { check: canManageBoard });
    const message = "시험 보드에 학생이 풀 퀴즈 활동으로 만들어 줘";
    for (const picked of [pickBoard(boards, "시험", "", { message }), pickBoard(boards, "[Muse 시험] 게시판", "", { message, heard: "" })]) {
      expect(picked.board).toBeUndefined();
      expect(picked.said).toBeTruthy();
      expect(picked.candidates.map((row) => row.name)).toEqual(["개발팀"]);
    }
    await Board(EVAL_ACADEMY).deleteOne({ _id: hidden._id });
  });

  test("옮길 보드 후보도 목록에 있는 보드만이라 화면에 보드가 하나면 0곳이다(#1261 19라운드)", async () => {
    const boards = await loadManageableBoards(ctx({ boardId: String(dev._id) }), { check: canManageBoard });
    expect(boards.map((row) => row.name)).toContain("[Muse 시험] 비공개 보드");
    const out = moveChoices(boards, dev, { title: "회의록" });
    expect(out.choices).toEqual([]);
    expect(mustSayLines(out.mustSay)).toEqual(["옮길 수 있는 보드: 0곳"]);
  });

  test("지금 연 보드는 목록 밖이어도 맨 앞에 두고 그대로 고른다", async () => {
    const boards = await loadManageableBoards(ctx({ boardId: String(muse._id) }), { check: canManageBoard });
    expect(String(boards[0]._id)).toBe(String(muse._id));
    expect(pickBoard(boards, "", String(muse._id)).board.name).toBe("[Muse 시험] 비공개 보드");
    expect(String(dev._id)).not.toBe(String(muse._id));
  });
});
