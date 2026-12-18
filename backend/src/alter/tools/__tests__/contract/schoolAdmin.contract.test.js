/**
 * 계약 시험: 학교 관리자가 읽는 두 도구가 관리 화면과 같은 값을 본다(계획 6묶음, 메모리 DB).
 * - search_school_users ↔ 학교 관리 「사용자」 탭(GET /users?sid=, frontend pages/admin/schools/tab/users/User.tsx: 이름·아이디·등급 열)과
 *   학기 화면의 등록(GET /seasons/:id 의 registrations: 역할·학년·반·담임·부담임). 사람마다 아이디·등급·역할·학년·반·담임·부담임이 같아야 한다.
 *   도구는 학교 관리자만 쓴다. 교사·학생에게는 명단을 내놓지 않는지만 본다(사용자 탭은 관리 화면이다. 다만 목록 API 자체는
 *   utils/userVisibility.js가 학교 소속 누구에게나 디렉터리 항목으로 연다).
 * - find_settings(학기 설정) ↔ 학기 화면(GET /seasons/:id 의 season): 학기 활성, 이번 학기 AI 사용, 개설·수강신청·평가 권한(교사·학생)의
 *   지금 값이 같아야 한다. 학기 설정은 학교 관리자만 바꾸므로 교사에게는 지금 값 없이 관리자만 바꾼다고 알리는지 본다.
 * 지금 다른 곳은 knownGaps.js에 적힌 것만 허용한다.
 */
import { Season } from "../../../../models/index.js";
import { router as userRoutes } from "../../../../routes/users.js";
import { router as seasonRoutes } from "../../../../routes/seasons.js";
import { getSetting } from "../../lib/settingsCatalog.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../../eval/mongo.js";
import { contractTool } from "./contractTool.js";
import { callScreen } from "./screenRoute.js";
import { PEOPLE, SCHOOL, SEASON_ID, toolCtx } from "./fixtureSchool.js";
import { seedContractRoster } from "./fixtureRoster.js";
import { gapsFor } from "./knownGaps.js";

// 컨트롤러가 끌어오는 p-queue는 ESM 전용이라 jest(바벨 변환)가 읽지 못한다(courses.contract.test.js와 같음).
jest.mock("p-queue", () => ({
  __esModule: true,
  default: class PQueue {
    on() {
      return this;
    }
    add(task) {
      return Promise.resolve().then(task);
    }
  },
}));

const usersTool = contractTool("search_school_users");
const settingsTool = contractTool("find_settings");

const MANAGERS = ["academyAdmin", "schoolManager"];
const NOT_MANAGERS = ["teacher", "otherTeacher"];

const sorted = (values) => [...(values || [])].sort();
const expected = (tool, screenKeys, person) => {
  const onlyScreen = new Set(gapsFor(tool, person, "screen"));
  return sorted(new Set([...screenKeys.filter((key) => !onlyScreen.has(key)), ...gapsFor(tool, person, "tool")]));
};

/** 사용자 탭 「등급」 열(user.schoolLevel: 그 학교에서의 등급)의 글자를 도구의 등급 이름으로. */
const TAB_LEVEL = { owner: "소유자", admin: "아카데미 관리자", manager: "학교 관리자", member: "구성원" };
const ROLE = { teacher: "교사", student: "학생" };
const userKey = ({ id, level, role, grade = "", group = "", homeroom = "", subHomeroom = "" }) =>
  [id, level, role, grade, group, homeroom, subHomeroom].join("|");

const screenUsers = async (person) => {
  const list = await callScreen(userRoutes, { path: "/", user: PEOPLE[person], academyId: EVAL_ACADEMY, query: { sid: String(SCHOOL._id) } });
  if (list.status !== 200) throw new Error(`사용자 탭 ${list.status}`);
  const season = await callScreen(seasonRoutes, { path: `/${SEASON_ID}`, user: PEOPLE[person], academyId: EVAL_ACADEMY });
  if (season.status !== 200) throw new Error(`학기 화면 ${season.status}`);
  const regs = new Map(season.body.registrations.map((reg) => [String(reg.userId), reg]));
  return sorted(
    list.body.users.map((user) => {
      const reg = regs.get(String(user.userId));
      const student = reg?.role === "student";
      return userKey({
        id: user.userId,
        level: TAB_LEVEL[user.schoolLevel] || "구성원",
        role: ROLE[reg?.role] || "미등록",
        grade: student ? String(reg.grade ?? "") : "",
        group: student ? String(reg.group ?? "") : "",
        homeroom: student ? String(reg.teacherName ?? "") : "",
        subHomeroom: student ? String(reg.subTeacherName ?? "") : "",
      });
    })
  );
};

const toolUsers = async (person) => {
  const out = await usersTool.execute(toolCtx(person), { limit: 100 });
  return { out, keys: sorted((out.users || []).map(userKey)) };
};

/** 비교하는 학기 설정: 설정 id → 학기 화면 값에서 기대하는 글자. */
const SEASON_VALUES = {
  "season.activated": (s) => (s.isActivated ? "활성" : "비활성"),
  "season.aiEnabled": (s) => (s.aiSettings?.enabled ? "켜짐" : "꺼짐"),
  "season.syllabus.teacher": (s) => (s.permissionSyllabusV2?.teacher ? "열림" : "닫힘"),
  "season.syllabus.student": (s) => (s.permissionSyllabusV2?.student ? "열림" : "닫힘"),
  "season.enrollment.teacher": (s) => (s.permissionEnrollmentV2?.teacher ? "열림" : "닫힘"),
  "season.enrollment.student": (s) => (s.permissionEnrollmentV2?.student ? "열림" : "닫힘"),
  "season.evaluation.teacher": (s) => (s.permissionEvaluationV2?.teacher ? "열림" : "닫힘"),
  "season.evaluation.student": (s) => (s.permissionEvaluationV2?.student ? "열림" : "닫힘"),
};

const settingRow = async (person, id) => {
  const label = getSetting(id)?.label;
  if (!label) throw new Error(`설정 ${id}이 카탈로그에 없음`);
  const out = await settingsTool.execute(toolCtx(person), { query: label });
  return (out.settings || []).find((row) => row.id === id) || null;
};

beforeAll(async () => {
  await startEvalMongo();
  await seedContractRoster();
  // 값이 서로 달라야 섞여도 드러난다.
  await Season(EVAL_ACADEMY).updateOne(
    { _id: SEASON_ID },
    {
      $set: {
        isActivated: true,
        aiSettings: { enabled: true, permission: { teacher: true, student: false } },
        permissionSyllabusV2: { teacher: true, student: false, exceptions: [] },
        permissionEnrollmentV2: { teacher: false, student: true, exceptions: [] },
        permissionEvaluationV2: { teacher: true, student: false, exceptions: [] },
      },
    },
    { strict: false }
  );
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe("고정 시험 자료", () => {
  it("사용자 탭에는 이 학교 소속 아홉 명이 보이고 옆학교 윤학생은 없다", async () => {
    const keys = await screenUsers("academyAdmin");
    expect(keys).toHaveLength(9);
    expect(keys.some((key) => key.startsWith("ctyoon|"))).toBe(false);
  });
});

describe("search_school_users ↔ 사용자 탭·학기 등록", () => {
  for (const person of MANAGERS) {
    it(`${person}: 사람마다 아이디·등급·역할·학년·반·담임이 같다`, async () => {
      const { out, keys } = await toolUsers(person);
      expect(keys).toEqual(expected("search_school_users", await screenUsers(person), person));
      expect(out.total).toBe(keys.length);
      expect(Boolean(out.truncated)).toBe(false);
    });
  }

  for (const person of [...NOT_MANAGERS, "student"]) {
    it(`${person}: 명단을 내놓지 않는다(학교 관리자만)`, async () => {
      const { out } = await toolUsers(person);
      expect(out.users || []).toEqual([]);
    });
  }

  it("knownGaps에 적은 차이는 지금도 실제로 있다(고쳐지면 목록에서 지운다)", async () => {
    for (const person of MANAGERS) {
      const screen = await screenUsers(person);
      const { keys } = await toolUsers(person);
      for (const item of gapsFor("search_school_users", person, "tool")) {
        expect([person, item, keys.includes(item), screen.includes(item)]).toEqual([person, item, true, false]);
      }
      for (const item of gapsFor("search_school_users", person, "screen")) {
        expect([person, item, screen.includes(item), keys.includes(item)]).toEqual([person, item, true, false]);
      }
    }
  });
});

describe("find_settings(학기 설정) ↔ 학기 화면", () => {
  for (const person of MANAGERS) {
    it(`${person}: 학기 설정의 지금 값이 화면과 같다`, async () => {
      const screen = await callScreen(seasonRoutes, { path: `/${SEASON_ID}`, user: PEOPLE[person], academyId: EVAL_ACADEMY });
      expect(screen.status).toBe(200);
      const season = screen.body.season.toObject ? screen.body.season.toObject() : screen.body.season;
      for (const [id, want] of Object.entries(SEASON_VALUES)) {
        const row = await settingRow(person, id);
        expect([id, row?.current]).toEqual([id, want(season)]);
      }
    });
  }

  for (const person of NOT_MANAGERS) {
    it(`${person}: 지금 값 없이 학교 관리자만 바꾼다고 알린다`, async () => {
      for (const id of Object.keys(SEASON_VALUES)) {
        const row = await settingRow(person, id);
        expect([id, row?.current]).toEqual([id, undefined]);
        expect(String(row?.note || "")).toContain("관리자");
      }
    });
  }
});
