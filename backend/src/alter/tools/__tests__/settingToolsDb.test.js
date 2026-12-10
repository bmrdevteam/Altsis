/**
 * 설정 조작 도구의 실제 저장 경로: propose(확인 카드 문구) → commit(저장) → Mongo.
 * 주간 표시 요일, 활동 공개 설정, 학기 권한을 화면과 같은 권한으로 바꾸는지 본다.
 */
import mongoose from "mongoose";
import { AltForm, Board, CalendarSetting, Registration, Season } from "../../../models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../eval/mongo.js";
import { getTool } from "../registry.js";
import { describeDays } from "../defs/setCalendarViewDays.tool.js";
import { permissionChanges } from "../defs/setSeasonPermission.tool.js";

const schoolId = new mongoose.Types.ObjectId();
const teacher = {
  _id: new mongoose.Types.ObjectId(),
  auth: "member",
  userId: "t1",
  userName: "김교사",
  schools: [{ school: schoolId, schoolId: "S1", schoolAuth: "member" }],
};
const manager = {
  _id: new mongoose.Types.ObjectId(),
  auth: "member",
  userId: "m1",
  userName: "박관리",
  schools: [{ school: schoolId, schoolId: "S1", schoolAuth: "manager" }],
};
let season;
let board;

const ctxOf = (user) => ({
  academyId: EVAL_ACADEMY,
  user,
  school: { _id: schoolId },
  schoolId: String(schoolId),
  seasonId: String(season._id),
  mode: "chat",
});

const run = async (name, user, input) => {
  const tool = getTool(name);
  const plan = await tool.propose(ctxOf(user), input);
  if (plan.error) return { plan };
  const done = await tool.commit(ctxOf(user), input, { pin: plan.pin });
  return { plan, done };
};

beforeAll(async () => {
  await startEvalMongo();
  season = await Season(EVAL_ACADEMY).create({
    school: schoolId,
    schoolId: "S1",
    schoolName: "별무리",
    year: "2026학년도",
    term: "4쿼터",
  });
  board = await Board(EVAL_ACADEMY).create({
    school: schoolId,
    schoolId: "S1",
    schoolName: "별무리",
    name: "10학년 교사방",
    slug: "teachers-10",
  });
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe("주간 표시 요일", () => {
  it("요일 목록을 사람 말로 적는다", () => {
    expect(describeDays([1, 2, 3, 4, 5])).toBe("월~금");
    expect(describeDays([0, 1, 2, 3, 4, 5, 6])).toBe("일~토(매일)");
    expect(describeDays([0, 6])).toBe("일, 토");
  });

  it("확인 카드에 바뀌기 전후를 적고, 누르면 본인 설정만 바꾼다", async () => {
    const { plan, done } = await run("set_calendar_view_days", teacher, { days: [5, 1, 2, 3, 4] });
    expect(plan.summary).toBe("일정 화면 주간 보기의 표시 요일을 일~토(매일)에서 월~금으로 바꿉니다.");
    expect(done.refresh).toBe("calendarSettings");
    const saved = await CalendarSetting(EVAL_ACADEMY).findOne({ user: teacher._id }).lean();
    expect(saved.visibleDays).toEqual([1, 2, 3, 4, 5]);
    expect(await CalendarSetting(EVAL_ACADEMY).findOne({ user: manager._id })).toBeNull();
  });

  it("이미 같으면 카드를 만들지 않는다", async () => {
    const { plan } = await run("set_calendar_view_days", teacher, { days: [1, 2, 3, 4, 5] });
    expect(plan.error).toBe("INVALID_INPUT");
    expect(plan.summary).toContain("이미 월~금");
  });
});

describe("활동 공개 설정", () => {
  let mine;
  beforeAll(async () => {
    mine = await AltForm(EVAL_ACADEMY).create({
      board: board._id,
      school: schoolId,
      title: "성경 통독",
      creator: teacher._id,
      isDraft: false,
    });
    await AltForm(EVAL_ACADEMY).create({
      board: board._id,
      school: schoolId,
      title: "남의 독서 기록",
      creator: new mongoose.Types.ObjectId(),
      isDraft: false,
    });
  });

  it("띄어쓰기가 달라도 내 활동을 찾아 비공개로 바꾼다", async () => {
    const { plan, done } = await run("set_activity_visibility", teacher, { activity: "성경통독", visibility: "private" });
    expect(plan.summary).toContain("보드 「10학년 교사방」의 활동 「성경 통독」을 비공개로 바꿉니다.");
    expect(done.summary).toBe("「성경 통독」을 비공개로 바꿨습니다.");
    expect((await AltForm(EVAL_ACADEMY).findById(mine._id).lean()).isDraft).toBe(true);
  });

  it("이미 비공개면 카드를 만들지 않고, 다시 공개로 되돌릴 수 있다", async () => {
    const again = await run("set_activity_visibility", teacher, { activity: "성경 통독", visibility: "private" });
    expect(again.plan.summary).toBe("「성경 통독」은 이미 비공개입니다.");
    await run("set_activity_visibility", teacher, { activity: "성경 통독", visibility: "public" });
    expect((await AltForm(EVAL_ACADEMY).findById(mine._id).lean()).isDraft).toBe(false);
  });

  it("남이 만든 활동은 보드·학교 관리자가 아니면 찾지도 바꾸지도 않는다", async () => {
    const { plan } = await run("set_activity_visibility", teacher, { activity: "남의 독서 기록", visibility: "private" });
    expect(plan.error).toBe("NOT_FOUND");
    const byManager = await run("set_activity_visibility", manager, { activity: "남의 독서 기록", visibility: "private" });
    expect(byManager.done.summary).toContain("비공개로 바꿨습니다");
  });

  it("같은 이름이 여럿이면 후보와 id를 보여 주고 고르게 한다", async () => {
    await AltForm(EVAL_ACADEMY).create({ board: board._id, school: schoolId, title: "성경 통독 2반", creator: teacher._id });
    const { plan } = await run("set_activity_visibility", teacher, { activity: "성경 통독", visibility: "private" });
    expect(plan.error).toBe("INVALID_INPUT");
    expect(plan.summary).toContain("같은 이름의 활동이 2개");
    expect(plan.summary).toContain(String(mine._id));
  });
});

describe("학기 권한", () => {
  beforeAll(async () => {
    await Registration(EVAL_ACADEMY).create([
      { season: season._id, school: schoolId, user: teacher._id, userId: "t1", userName: "김교사", role: "teacher", year: "2026학년도", term: "4쿼터" },
      { season: season._id, school: schoolId, user: new mongoose.Types.ObjectId(), userId: "s1", userName: "이학생", role: "student", year: "2026학년도", term: "4쿼터" },
    ]);
  });

  it("바뀌는 역할만 적는다", () => {
    expect(permissionChanges({ teacher: false, student: false }, { teacher: true })).toEqual(["교사 닫힘 → 열림"]);
    expect(permissionChanges({ teacher: true }, { teacher: true })).toEqual([]);
  });

  it("학교 관리자가 아니면 바꾸지 못한다", async () => {
    const { plan } = await run("set_season_permission", teacher, { type: "evaluation", teacher: true });
    expect(plan.error).toBe("FORBIDDEN");
  });

  it("관리자는 이번 학기 교사 평가 권한을 열고, 교사 등록에도 반영된다", async () => {
    const { plan, done } = await run("set_season_permission", manager, { type: "evaluation", teacher: true });
    expect(plan.summary).toBe("2026학년도 4쿼터 평가 권한을 바꿉니다: 교사 닫힘 → 열림.");
    expect(done.summary).toContain("교사 닫힘 → 열림");
    const saved = await Season(EVAL_ACADEMY).findById(season._id).lean();
    expect(saved.permissionEvaluationV2.teacher).toBe(true);
    expect(saved.permissionEvaluationV2.student).toBe(false);
    const reg = await Registration(EVAL_ACADEMY).findOne({ season: season._id, role: "teacher" }).lean();
    expect(reg.permissionEvaluationV2).toBe(true);
    const stu = await Registration(EVAL_ACADEMY).findOne({ season: season._id, role: "student" }).lean();
    expect(stu.permissionEvaluationV2).not.toBe(true);
  });

  it("누구의 권한인지 없으면 카드를 만들지 않는다", async () => {
    const { plan } = await run("set_season_permission", manager, { type: "evaluation" });
    expect(plan.error).toBe("INVALID_INPUT");
  });
});
