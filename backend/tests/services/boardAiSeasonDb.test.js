/**
 * 보드 AI가 따르는 학기와 보드 AI 채팅의 문턱을 실제 DB로 본다. 메모리 DB에서만 돈다(alter/eval/mongo.js).
 */
import mongoose from "mongoose";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { Registration, School, Season } from "../../src/models/index.js";
import { resolveBoardAiSeason } from "../../src/services/boardAiSeason.js";
import { isBoardAiChatOn, openBoardAiChat } from "../../src/services/aiChat.js";

let mockAcademy;
jest.mock("../../src/services/aiCredentials.js", () => ({
  ...jest.requireActual("../../src/services/aiCredentials.js"),
  loadAcademyForAi: async () => mockAcademy,
}));
let mockQuotaError = null;
jest.mock("../../src/services/aiUsageQuota.js", () => ({
  ...jest.requireActual("../../src/services/aiUsageQuota.js"),
  assertAiUserQuota: async () => {
    if (mockQuotaError) throw mockQuotaError;
  },
}));

const oid = () => new mongoose.Types.ObjectId();
const ON = { enabled: true, permission: { teacher: true, student: true } };
const OFF = { enabled: false, permission: { teacher: true, student: true } };

let school;
let otherSchool;
let user;
beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(() => {
  school = oid();
  otherSchool = oid();
  user = { _id: oid(), userId: "u1", userName: "학생", auth: "member", schools: [] };
  mockQuotaError = null;
  mockAcademy = {
    academyId: EVAL_ACADEMY,
    aiEnabled: true,
    aiApiKey: "k",
    alterStudentModeEnabled: true,
    plans: { ctrl: { enabled: true } },
  };
});

// 검사와 상관없는 필수 칸까지 채우지 않도록 모델의 저장 훅을 지나지 않고 넣는다.
const addSeason = async (aiSettings, of = school, isActivated = false) => {
  const _id = oid();
  await Season(EVAL_ACADEMY).collection.insertOne({ _id, school: of, year: String(_id), term: "1학기", isActivated, aiSettings });
  return String(_id);
};
const register = (season, { role = "student", isActivated = true, of = school, createdAt = new Date() } = {}) =>
  Registration(EVAL_ACADEMY).collection.insertOne({
    season: new mongoose.Types.ObjectId(season),
    school: of,
    user: user._id,
    role,
    isActivated,
    createdAt,
  });
const addSchool = (fields) => School(EVAL_ACADEMY).collection.insertOne({ _id: school, schoolId: String(school), aiBySchool: true, ...fields });
const board = (fields = {}) => ({ _id: oid(), school, scope: "school", ...fields });
const seasonOf = async (one, requested) => {
  const season = await resolveBoardAiSeason(EVAL_ACADEMY, one, user, requested);
  return season ? String(season._id) : null;
};
const refusal = (one, requested) =>
  openBoardAiChat(EVAL_ACADEMY, one, user, requested).then(
    () => "열림",
    (err) => `${err.status} ${err.code}`
  );

describe("보드 AI가 따르는 학기", () => {
  test("학기 보드는 보낸 학기와 상관없이 그 보드의 학기", async () => {
    const mine = await addSeason(OFF);
    const open = await addSeason(ON);
    await register(mine);
    await register(open);
    expect(await seasonOf(board({ scope: "season", season: mine }), open)).toBe(mine);
  });

  test("학교 보드는 등록된 활성 학기만 받는다", async () => {
    const now = await addSeason(OFF);
    const also = await addSeason(ON);
    const notMine = await addSeason(ON);
    const closed = await addSeason(ON);
    await register(also, { createdAt: new Date("2026-01-01") });
    await register(now, { createdAt: new Date("2026-06-01") });
    await register(closed, { isActivated: false, createdAt: new Date("2026-07-01") });
    expect(await seasonOf(board(), also)).toBe(also);
    for (const sent of [undefined, "", notMine, closed, String(oid()), "x", { $ne: null }, [also]]) {
      expect(await seasonOf(board(), sent)).toBe(now);
    }
  });

  test("다른 학교의 학기는 등록돼 있어도 받지 않는다", async () => {
    const now = await addSeason(OFF);
    const elsewhere = await addSeason(ON, otherSchool);
    await register(now);
    await register(elsewhere, { of: otherSchool });
    expect(await seasonOf(board(), elsewhere)).toBe(now);
  });

  test("학교 관리자는 등록이 없어도 자기 학교의 학기를 고른다", async () => {
    const season = await addSeason(ON);
    const elsewhere = await addSeason(ON, otherSchool);
    user.schools = [{ school, schoolAuth: "manager" }];
    expect(await seasonOf(board(), season)).toBe(season);
    expect(await seasonOf(board(), elsewhere)).toBeNull();
  });

  test("등록이 없으면 정하지 못한다", async () => {
    expect(await seasonOf(board(), await addSeason(ON))).toBeNull();
  });
});

describe("보드 AI 채팅", () => {
  const PERMISSION = { permission: { teacher: true, student: true } };

  test("학원·학교·학기·역할이 모두 허용하면 열린다", async () => {
    await addSchool({ aiConfig: PERMISSION });
    await register(await addSeason(ON));
    expect(await refusal(board())).toBe("열림");
    expect(await isBoardAiChatOn(EVAL_ACADEMY, board(), user)).toBe(true);
  });

  test("학교 단위로 정하지 않은 학교는 활성 학기의 예전 값을 따른다(보낸 학기와 상관없이)", async () => {
    await addSchool({ aiBySchool: undefined, aiConfig: PERMISSION });
    await register(await addSeason({ ...OFF }, school, true));
    expect(await refusal(board(), await addSeason(ON))).toBe("403 AI_NOT_ENABLED");
    expect(await isBoardAiChatOn(EVAL_ACADEMY, board(), user)).toBe(false);
  });

  test("학교에서 껐으면 막힌다", async () => {
    await addSchool({ aiEnabled: false, aiConfig: PERMISSION });
    await register(await addSeason(ON));
    expect(await refusal(board())).toBe("403 AI_NOT_ENABLED");
  });

  test("학생 사용을 막았으면 학생은 막히고 교사는 열린다", async () => {
    await addSchool({ aiConfig: { permission: { teacher: true, student: false } } });
    const season = await addSeason(ON);
    await register(season);
    expect(await refusal(board())).toBe("403 PERMISSION_DENIED");
    await Registration(EVAL_ACADEMY).collection.updateOne({ user: user._id }, { $set: { role: "teacher" } });
    expect(await refusal(board())).toBe("열림");
  });

  test("학원의 학생 모드가 꺼져 있으면 학생은 막힌다", async () => {
    mockAcademy.alterStudentModeEnabled = false;
    await addSchool({ aiConfig: PERMISSION });
    await register(await addSeason(ON));
    expect(await refusal(board())).toBe("403 PERMISSION_DENIED");
  });

  test("등록된 학기가 없으면 막힌다", async () => {
    await addSchool({ aiConfig: PERMISSION });
    expect(await refusal(board(), await addSeason(ON))).toBe("403 PERMISSION_DENIED");
  });

  test("학기를 시작하지 않은 학교의 구성원은 학교가 구성원을 허용했을 때만 열린다", async () => {
    user.schools = [{ school, schoolAuth: "member" }];
    await addSchool({ aiConfig: PERMISSION });
    expect(await refusal(board())).toBe("403 PERMISSION_DENIED");
    await School(EVAL_ACADEMY).collection.updateOne({ _id: school }, { $set: { "aiConfig.permission.member": true } });
    expect(await refusal(board())).toBe("열림");
    // 학기를 열면 등록이 곧 역할이다.
    await addSeason(ON, school, true);
    expect(await refusal(board())).toBe("403 PERMISSION_DENIED");
  });

  test("지난 학기 등록만 있는 사람은 학기 없는 구성원으로 들어오지 못한다", async () => {
    user.schools = [{ school, schoolAuth: "member" }];
    await addSchool({ aiConfig: { permission: { teacher: true, student: false, member: true } } });
    await register(await addSeason(ON), { isActivated: false });
    expect(await refusal(board())).toBe("403 PERMISSION_DENIED");
  });

  test("학기 보드의 학기를 찾지 못하면 학교로 열지 않는다", async () => {
    user.schools = [{ school, schoolAuth: "manager" }];
    await addSchool({ aiConfig: PERMISSION });
    expect(await refusal(board({ scope: "season", season: oid() }))).toBe("403 AI_NOT_ENABLED_FOR_SEASON");
  });

  test("사용 한도가 찼으면 채팅은 켜진 것으로 보이고 보내기는 막힌다", async () => {
    await addSchool({ aiConfig: PERMISSION });
    await register(await addSeason(ON));
    mockQuotaError = Object.assign(new Error("AI_USAGE_LIMIT_EXCEEDED"), { status: 403, code: "AI_USAGE_LIMIT_EXCEEDED" });
    expect(await refusal(board())).toBe("403 AI_USAGE_LIMIT_EXCEEDED");
    expect(await isBoardAiChatOn(EVAL_ACADEMY, board(), user)).toBe(true);
  });
});
