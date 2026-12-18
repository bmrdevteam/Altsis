/**
 * 양식·응답 API가 꺼진 보드(isActive false)를 없는 보드와 같게 보는지 지킨다.
 * 컨트롤러마다 보드를 손으로 찾으며 isActive를 빠뜨려, 꺼진 보드에 남은 양식에도 응답을 저장·제출할 수 있었다
 * (Alter 계약 시험 「지운 보드 설문」). 판정은 services/liveFormBoard.js 한 곳에 둔다.
 */
import fs from "fs";
import path from "path";
import { fakeModels } from "../helpers/fakeModels.js";
import { findLiveBoard, isLiveDoc, loadLiveFormBoard } from "../../src/services/liveFormBoard.js";

jest.mock("../../src/models/index.js", () => require("../helpers/fakeModels.js").mockModelsModule(["AltForm", "Board"]));

const ACADEMY = "academy1";

beforeEach(() => {
  fakeModels.reset();
  fakeModels.put("Board", { _id: "liveBoard", isActive: true }, { _id: "goneBoard", isActive: false }, { _id: "oldBoard" });
  fakeModels.put(
    "AltForm",
    { _id: "liveForm", board: "liveBoard", isActive: true },
    { _id: "goneBoardForm", board: "goneBoard", isActive: true },
    { _id: "missingBoardForm", board: "nowhere", isActive: true },
    { _id: "goneForm", board: "liveBoard", isActive: false }
  );
});

describe("liveFormBoard", () => {
  test("isLiveDoc: isActive가 false로 적힌 것만 꺼진 것으로 본다", () => {
    expect(isLiveDoc(null)).toBe(false);
    expect(isLiveDoc({ isActive: false })).toBe(false);
    expect(isLiveDoc({ isActive: true })).toBe(true);
    expect(isLiveDoc({})).toBe(true);
  });

  test("findLiveBoard: 꺼진 보드와 없는 보드는 null", async () => {
    expect((await findLiveBoard(ACADEMY, "liveBoard"))?._id).toBe("liveBoard");
    expect((await findLiveBoard(ACADEMY, { _id: "liveBoard" }))?._id).toBe("liveBoard");
    expect((await findLiveBoard(ACADEMY, "oldBoard"))?._id).toBe("oldBoard");
    expect(await findLiveBoard(ACADEMY, "goneBoard")).toBeNull();
    expect(await findLiveBoard(ACADEMY, "nowhere")).toBeNull();
    expect(await findLiveBoard(ACADEMY, undefined)).toBeNull();
  });

  test("loadLiveFormBoard: 양식과 보드가 모두 살아 있을 때만 돌려준다", async () => {
    const ok = await loadLiveFormBoard(ACADEMY, "liveForm");
    expect([ok.form?._id, ok.board?._id, ok.error]).toEqual(["liveForm", "liveBoard", undefined]);
    expect((await loadLiveFormBoard(ACADEMY, "liveForm", { lean: true })).board?._id).toBe("liveBoard");
    expect((await loadLiveFormBoard(ACADEMY, "goneBoardForm")).error).toEqual({ status: 404, message: "BOARD_NOT_FOUND" });
    expect((await loadLiveFormBoard(ACADEMY, "missingBoardForm")).error).toEqual({ status: 404, message: "BOARD_NOT_FOUND" });
    expect((await loadLiveFormBoard(ACADEMY, "goneForm")).error).toEqual({ status: 404, message: "FORM_NOT_FOUND" });
    expect((await loadLiveFormBoard(ACADEMY, "nothing")).error).toEqual({ status: 404, message: "FORM_NOT_FOUND" });
  });
});

describe("양식·응답 컨트롤러는 보드를 손으로 찾지 않는다", () => {
  const controllers = path.join(__dirname, "../../src/controllers");
  const read = (file) => fs.readFileSync(path.join(controllers, file), "utf8");

  test.each(["altSheetRows.js", "altForms.js", "altFormFavorites.js", "formAiChat.js"])(
    "%s: Board(...)를 직접 부르지 않고 findLiveBoard·loadLiveFormBoard를 쓴다",
    (file) => {
      expect(read(file).match(/\bBoard\(/g) || []).toEqual([]);
    }
  );

  test("어느 컨트롤러도 양식·응답 행의 보드를 직접 찾지 않는다", () => {
    const offenders = fs
      .readdirSync(controllers)
      .filter((file) => file.endsWith(".js"))
      .filter((file) => /Board\([^)]*\)\.findById\(\s*(form|row|original)\.board\b/.test(read(file)));
    expect(offenders).toEqual([]);
  });

  // ESM은 가져오지 않은 이름을 불러도 파일을 읽을 때 실패하지 않고, 그 요청이 올 때에야 ReferenceError가 난다.
  // 브랜치를 합치며 가져오기 줄이 빠진 적이 있어(test-backend), 부르는 파일은 반드시 가져오는지 확인한다.
  test("findLiveBoard·loadLiveFormBoard를 부르는 파일은 모두 그 이름을 가져온다", () => {
    const src = path.join(__dirname, "../../src");
    const walk = (dir) =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === "node_modules" || entry.name === "__tests__" ? [] : walk(full);
        return entry.name.endsWith(".js") ? [full] : [];
      });
    const missing = [];
    for (const file of walk(src)) {
      if (file.endsWith(path.join("services", "liveFormBoard.js"))) continue;
      const text = fs.readFileSync(file, "utf8");
      const imported = text.match(/import\s*\{([^}]*)\}\s*from\s*["'][^"']*liveFormBoard\.js["']/);
      const names = imported ? imported[1].split(",").map((name) => name.trim()) : [];
      for (const fn of ["findLiveBoard", "loadLiveFormBoard"]) {
        if (new RegExp(`\\b${fn}\\(`).test(text) && !names.includes(fn)) missing.push(`${path.relative(src, file)}: ${fn}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
