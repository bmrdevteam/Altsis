/**
 * 글·댓글·설문 응답 API가 지운 보드(isActive false)에 남은 글을 없는 글과 같게 보는지 지킨다.
 * 양식·응답(services/liveFormBoard.js)과 같은 빈틈이 글 쪽에도 있었다: 글을 찾은 뒤 보드를 손으로 찾으며 isActive를 보지 않아,
 * 지운 보드의 글을 읽고 댓글·설문 응답을 남길 수 있었다. 판정은 services/livePostBoard.js 한 곳에 둔다.
 */
import fs from "fs";
import path from "path";
import { fakeModels } from "../helpers/fakeModels.js";
import { callsWithoutImport } from "../helpers/importGuard.js";
import { loadLivePostBoard } from "../../src/services/livePostBoard.js";

jest.mock("../../src/models/index.js", () => require("../helpers/fakeModels.js").mockModelsModule(["Post", "Board"]));

const ACADEMY = "academy1";

beforeEach(() => {
  fakeModels.reset();
  fakeModels.put("Board", { _id: "liveBoard", isActive: true }, { _id: "goneBoard", isActive: false }, { _id: "oldBoard" });
  fakeModels.put(
    "Post",
    { _id: "livePost", board: "liveBoard", isActive: true },
    { _id: "oldBoardPost", board: "oldBoard", isActive: true },
    { _id: "goneBoardPost", board: "goneBoard", isActive: true },
    { _id: "missingBoardPost", board: "nowhere", isActive: true },
    { _id: "gonePost", board: "liveBoard", isActive: false }
  );
});

describe("loadLivePostBoard", () => {
  test("살아 있는 보드의 살아 있는 글만 글과 보드를 돌려준다", async () => {
    const ok = await loadLivePostBoard(ACADEMY, "livePost");
    expect([ok.post?._id, ok.board?._id, ok.error]).toEqual(["livePost", "liveBoard", undefined]);
    expect((await loadLivePostBoard(ACADEMY, "livePost", { lean: true })).board?._id).toBe("liveBoard");
    expect((await loadLivePostBoard(ACADEMY, "oldBoardPost")).board?._id).toBe("oldBoard");
  });

  test("지운 보드·없는 보드의 글은 보드 없음, 지운 글·없는 글은 글 없음으로 404", async () => {
    expect((await loadLivePostBoard(ACADEMY, "goneBoardPost")).error).toEqual({ status: 404, message: "BOARD_NOT_FOUND" });
    expect((await loadLivePostBoard(ACADEMY, "missingBoardPost")).error).toEqual({ status: 404, message: "BOARD_NOT_FOUND" });
    expect((await loadLivePostBoard(ACADEMY, "gonePost")).error).toEqual({ status: 404, message: "POST_NOT_FOUND" });
    expect((await loadLivePostBoard(ACADEMY, "nothing")).error).toEqual({ status: 404, message: "POST_NOT_FOUND" });
  });
});

describe("글·댓글·설문 응답 컨트롤러는 글과 보드를 손으로 찾지 않는다", () => {
  const src = path.join(__dirname, "../../src");
  const read = (file) => fs.readFileSync(path.join(src, "controllers", file), "utf8");

  test.each(["posts.js", "comments.js", "surveyResponses.js"])(
    "%s: Post(...).findById·Board(...).findById 대신 loadLivePostBoard·findLiveBoard를 쓴다",
    (file) => {
      const text = read(file);
      expect(text.match(/\bPost\([^)]*\)\s*\.findById\(/g) || []).toEqual([]);
      expect(text.match(/\bBoard\([^)]*\)\s*\.findById\(/g) || []).toEqual([]);
    }
  );

  test("loadLivePostBoard를 부르는 파일은 모두 그 이름을 가져온다", () => {
    expect(callsWithoutImport(src, "livePostBoard.js", ["loadLivePostBoard"])).toEqual([]);
    expect(callsWithoutImport(src, "liveFormBoard.js", ["findLiveBoard", "loadLiveFormBoard"])).toEqual([]);
  });
});
