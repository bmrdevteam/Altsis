/**
 * 설정 카탈로그와 find_settings·change_setting의 실제 저장 경로(propose → commit → Mongo).
 * 일정 표시, 활동 공개·마감·응답 설정, 학기 권한을 화면과 같은 권한으로 바꾸는지 본다.
 */
import mongoose from "mongoose";
import { AltForm, Board, CalendarSetting, Registration, School, Season } from "../../../models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../eval/mongo.js";
import { getTool } from "../registry.js";
import {
  describeDays,
  matchSettings,
  parseBoolean,
  parseDays,
  parseSeoulDateTime,
} from "../lib/settingsCatalog.js";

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
let rocket;

const ctxOf = (user) => ({
  academyId: EVAL_ACADEMY,
  user,
  school: { _id: schoolId },
  schoolId: String(schoolId),
  seasonId: String(season._id),
  mode: "chat",
});

const change = async (user, input) => {
  const tool = getTool("change_setting");
  const plan = await tool.propose(ctxOf(user), input);
  if (plan.error) return { plan };
  const done = await tool.commit(ctxOf(user), input, { pin: plan.pin });
  return { plan, done };
};
const find = (user, input) => getTool("find_settings").handler(ctxOf(user), input);

beforeAll(async () => {
  await startEvalMongo();
  await School(EVAL_ACADEMY).create({ _id: schoolId, schoolId: "S1", schoolName: "별무리" });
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
  rocket = await AltForm(EVAL_ACADEMY).create({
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
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe("값 알아듣기", () => {
  it("요일·켜기/끄기·날짜를 사람 말로 받는다", () => {
    expect(parseDays("월~금")).toEqual([1, 2, 3, 4, 5]);
    expect(parseDays("평일")).toEqual([1, 2, 3, 4, 5]);
    expect(parseDays("월부터 금까지")).toEqual([1, 2, 3, 4, 5]);
    expect(parseDays("월, 수, 금")).toEqual([1, 3, 5]);
    expect(parseDays("아무때나")).toBeNull();
    expect(describeDays([1, 2, 3, 4, 5])).toBe("월~금");
    expect(parseBoolean("허용")).toBe(true);
    expect(parseBoolean("닫기")).toBe(false);
    expect(parseSeoulDateTime("2026-12-20 18:00").toISOString()).toBe("2026-12-20T09:00:00.000Z");
    expect(parseSeoulDateTime("2026-12-20").toISOString()).toBe("2026-12-20T14:59:00.000Z");
    expect(parseSeoulDateTime("없음")).toBeNull();
    expect(parseSeoulDateTime("다음주")).toBeUndefined();
  });

  it("요청 말로 카탈로그의 설정을 고른다", () => {
    expect(matchSettings("주간 표시 요일을 월부터 금까지")[0].id).toBe("calendar.visibleDays");
    expect(matchSettings("성경 통독 활동 비공개로")[0].id).toBe("activity.visibility");
    expect(matchSettings("마감 연장해 줘")[0].id).toBe("activity.closeAt");
    expect(matchSettings("응답 수정 허용")[0].id).toBe("activity.allowResubmit");
    expect(matchSettings("이번 학기 평가 권한 열어 줘").map((s) => s.id)).toEqual(
      expect.arrayContaining(["season.evaluation.teacher", "season.evaluation.student"])
    );
  });
});

describe("일정 표시 (본인 설정)", () => {
  it("지금 값을 찾아 보여 주고, 카드에 전후를 적은 뒤 본인 설정만 바꾼다", async () => {
    const found = await find(teacher, { query: "주간 표시 요일" });
    expect(found.summary).toContain("calendar.visibleDays");
    expect(found.summary).toContain("지금: 일~토(매일)");
    const { plan, done } = await change(teacher, { setting: "calendar.visibleDays", value: "월~금" });
    expect(plan.summary).toBe("일정 주간 보기 표시 요일: 일~토(매일) → 월~금.");
    expect(done.refresh).toBe("calendarSettings");
    expect((await CalendarSetting(EVAL_ACADEMY).findOne({ user: teacher._id }).lean()).visibleDays).toEqual([1, 2, 3, 4, 5]);
    expect(await CalendarSetting(EVAL_ACADEMY).findOne({ user: manager._id })).toBeNull();
  });

  it("이미 같거나 알아듣지 못한 값이면 카드를 만들지 않는다", async () => {
    expect((await change(teacher, { setting: "calendar.visibleDays", value: "평일" })).plan.error).toBe("INVALID_INPUT");
    expect((await change(teacher, { setting: "calendar.visibleDays", value: "아무때나" })).plan.summary).toContain(
      "요일을 알아듣지 못했습니다"
    );
  });
});

describe("활동 설정", () => {
  it("띄어쓰기가 달라도 내 활동을 찾아 비공개로 바꾸고 되돌린다", async () => {
    const { plan } = await change(teacher, { setting: "activity.visibility", value: "비공개", target: "성경통독" });
    expect(plan.summary).toContain("「성경 통독」(10학년 교사방)의 활동 공개 여부: 공개 → 비공개.");
    expect((await AltForm(EVAL_ACADEMY).findById(rocket._id).lean()).isDraft).toBe(true);
    await change(teacher, { setting: "activity.visibility", value: "공개", target: "성경 통독" });
    expect((await AltForm(EVAL_ACADEMY).findById(rocket._id).lean()).isDraft).toBe(false);
  });

  it("마감 시각과 응답 수정 허용을 바꾸고, 시작이 마감보다 늦으면 저장하지 않는다", async () => {
    const close = await change(teacher, { setting: "activity.closeAt", value: "2099-12-20 18:00", target: "성경 통독" });
    expect(close.plan.summary).toContain("활동 마감 시각: 없음 → 2099년 12월 20일 (일) 18:00.");
    await change(teacher, { setting: "activity.allowResubmit", value: "허용", target: "성경 통독" });
    const saved = await AltForm(EVAL_ACADEMY).findById(rocket._id).lean();
    expect(new Date(saved.settings.closeAt).toISOString()).toBe("2099-12-20T09:00:00.000Z");
    expect(saved.settings.allowResubmit).toBe(true);
    const late = await change(teacher, { setting: "activity.openAt", value: "2099-12-25", target: "성경 통독" });
    expect(late.plan.error).toBe("INVALID_INPUT");
    expect(late.plan.summary).toContain("마감이 2099년 12월 20일 (일) 18:00");
    expect(late.plan.summary).toContain("activity.period");
  });

  it("활동 기간은 시작과 마감을 함께 옮기고, 뒤집힌 기간은 카드를 만들지 않는다(174묶음)", async () => {
    const wrong = await change(teacher, { setting: "activity.period", value: "2100-01-10 09:00 ~ 2100-01-05 18:00", target: "성경 통독" });
    expect(wrong.plan.summary).toContain("시작 시각이 마감 시각보다 앞서야 합니다.");
    // 마감(2099-12-20)보다 늦은 기간으로 통째로 옮긴다: 하나씩이면 시작을 먼저 바꿀 수 없다.
    const { plan } = await change(teacher, { setting: "activity.period", value: "2100-01-04 09:00 ~ 2100-01-15", target: "성경 통독" });
    expect(plan.summary).toContain("활동 기간: 없음 ~ 2099년 12월 20일 (일) 18:00 → 2100년 1월 4일 (월) 09:00 ~ 2100년 1월 15일 (금) 23:59.");
    const saved = await AltForm(EVAL_ACADEMY).findById(rocket._id).lean();
    expect(new Date(saved.settings.openAt).toISOString()).toBe("2100-01-04T00:00:00.000Z");
    expect(new Date(saved.settings.closeAt).toISOString()).toBe("2100-01-15T14:59:00.000Z");
    expect(saved.settings.allowResubmit).toBe(true);
    expect((await change(teacher, { setting: "activity.period", value: "2100-01-04", target: "성경 통독" })).plan.error).toBe("INVALID_INPUT");
    expect(matchSettings("「독서 감상문」 활동 기간을 1월 4일부터 15일까지로 바꿔 줘")[0].id).toBe("activity.period");
    expect(matchSettings("학기 기간을 3월 2일부터로 바꿔 줘").map((one) => one.id)).not.toContain("activity.period");
  });

  it("남이 만든 활동은 관리자가 아니면 찾지도 바꾸지도 않는다", async () => {
    const { plan } = await change(teacher, { setting: "activity.visibility", value: "비공개", target: "남의 독서 기록" });
    expect(plan.error).toBe("FORBIDDEN");
    const byManager = await change(manager, { setting: "activity.visibility", value: "비공개", target: "남의 독서 기록" });
    expect(byManager.done.summary).toContain("비공개로 바꿨습니다");
  });

  it("같은 이름이 여럿이면 후보와 id를 보여 주고 고르게 한다", async () => {
    await AltForm(EVAL_ACADEMY).create({ board: board._id, school: schoolId, title: "성경 통독 2반", creator: teacher._id });
    const { plan } = await change(teacher, { setting: "activity.visibility", value: "비공개", target: "성경" });
    expect(plan.summary).toContain("같은 이름의 활동이 여럿");
    expect(plan.summary).toContain(String(rocket._id));
    const found = await find(teacher, { query: "공개", target: "성경" });
    expect(found.candidates.length).toBe(2);
    // 모델이 글로만 되묻지 않게 도구가 선택지 카드를 바로 낸다. 고른 답("보드/활동")으로 하나가 찾아진다.
    expect(found.ask.options.map((o) => o.label)).toEqual(
      expect.arrayContaining(["10학년 교사방/성경 통독", "10학년 교사방/성경 통독 2반"])
    );
    const picked = await change(teacher, {
      setting: "activity.visibility",
      value: "비공개",
      target: "10학년 교사방/성경 통독 2반",
    });
    expect(picked.plan.summary).toContain("「성경 통독 2반」");
    const exact = await change(teacher, {
      setting: "activity.visibility",
      value: "비공개",
      target: "10학년 교사방/성경 통독",
    });
    expect(exact.plan.summary).toContain("「성경 통독」(10학년 교사방)");
  });
});

describe("학기 권한", () => {
  beforeAll(async () => {
    await Registration(EVAL_ACADEMY).create([
      { season: season._id, school: schoolId, user: teacher._id, userId: "t1", userName: "김교사", role: "teacher", year: "2026학년도", term: "4쿼터" },
      { season: season._id, school: schoolId, user: new mongoose.Types.ObjectId(), userId: "s1", userName: "이학생", role: "student", year: "2026학년도", term: "4쿼터" },
    ]);
  });

  it("학교 관리자가 아니면 바꾸지 못한다", async () => {
    const { plan } = await change(teacher, { setting: "season.evaluation.teacher", value: "열기" });
    expect(plan.error).toBe("FORBIDDEN");
  });

  it("관리자는 교사 평가 권한을 열고, 교사 등록에도 반영되며 학생은 그대로다", async () => {
    const { plan } = await change(manager, { setting: "season.evaluation.teacher", value: "열기" });
    expect(plan.summary).toBe("2026학년도 4쿼터의 평가 권한(교사): 닫힘 → 열림. 이번 학기 모든 교사에게 적용됩니다.");
    const saved = await Season(EVAL_ACADEMY).findById(season._id).lean();
    expect(saved.permissionEvaluationV2.teacher).toBe(true);
    expect(saved.permissionEvaluationV2.student).toBe(false);
    expect((await Registration(EVAL_ACADEMY).findOne({ role: "teacher" }).lean()).permissionEvaluationV2).toBe(true);
    expect((await Registration(EVAL_ACADEMY).findOne({ role: "student" }).lean()).permissionEvaluationV2).not.toBe(true);
  });
});

describe("카드 뒤에 바뀐 값", () => {
  it("카드를 만든 뒤 설정이 바뀌면 저장하지 않는다", async () => {
    const tool = getTool("change_setting");
    const input = { setting: "calendar.referenceTime", value: "09:00" };
    const plan = await tool.propose(ctxOf(teacher), input);
    await CalendarSetting(EVAL_ACADEMY).updateOne({ user: teacher._id }, { referenceTime: "08:00" });
    await expect(tool.commit(ctxOf(teacher), input, { pin: plan.pin })).rejects.toThrow("카드를 만든 뒤");
  });
});

describe("학교 관리", () => {
  it("요청 말로 학교 설정을 고른다", () => {
    expect(matchSettings("채팅 기능 꺼 줘")[0].id).toBe("school.chatEnabled");
    expect(matchSettings("학생도 보드 만들 수 있게 보드 생성 권한 열어 줘")[0].id).toBe("school.boardCreation.student");
    expect(matchSettings("활동 마감을 일정에 넣기 켜 줘")[0].id).toBe("school.boardNotify.formDeadlineCalendar");
    expect(matchSettings("학기 종료일 바꿔 줘")[0].id).toBe("season.period.end");
    // "기간"을 물으면 시작·종료일이 함께 나오고, "학기"라는 영역 말만으로 다른 학기 설정이 밀어내지 않는다.
    expect(matchSettings("이번 학기 기간이랑 활성화 상태 알려 줘").map((s) => s.id)).toEqual(
      expect.arrayContaining(["season.period.start", "season.period.end", "season.activated"])
    );
  });

  it("학교 관리자가 아니면 학교 설정을 바꾸지 못한다", async () => {
    const { plan } = await change(teacher, { setting: "school.chatEnabled", value: "끄기" });
    expect(plan.error).toBe("FORBIDDEN");
  });

  it("관리자는 채팅을 끄고 학생 보드 만들기 권한을 연다", async () => {
    const chat = await change(manager, { setting: "school.chatEnabled", value: "끄기" });
    expect(chat.plan.summary).toBe("별무리의 학교 채팅 기능: 켜짐 → 꺼짐. 끄면 이 학교에서 채팅을 쓸 수 없습니다.");
    await change(manager, { setting: "school.boardCreation.student", value: "켜기" });
    const saved = await School(EVAL_ACADEMY).findById(schoolId).lean();
    expect(saved.chatEnabled).toBe(false);
    expect(saved.boardCreationPermission.student).toBe(true);
    expect(saved.boardCreationPermission.teacher).toBe(false);
  });

  it("학기 종료일을 바꾸면 등록에도 같은 기간이 들어가고, 시작보다 앞서면 저장하지 않는다", async () => {
    await change(manager, { setting: "season.period.start", value: "2026-10-19" });
    const { plan } = await change(manager, { setting: "season.period.end", value: "2027-01-30" });
    expect(plan.summary).toContain("학기 종료일: 없음 → 2027-01-30.");
    const saved = await Season(EVAL_ACADEMY).findById(season._id).lean();
    expect(saved.period).toEqual({ start: "2026-10-19", end: "2027-01-30" });
    const reg = await Registration(EVAL_ACADEMY).findOne({ season: season._id }).lean();
    expect(reg.period).toEqual({ start: "2026-10-19", end: "2027-01-30" });
    await expect(change(manager, { setting: "season.period.end", value: "2026-01-01" })).rejects.toThrow(
      "학기 시작일이 종료일보다 늦을 수 없습니다."
    );
  });

  it("학기를 활성화하면 등록도 활성화되고, 비활성 카드는 무엇이 막히는지 적는다", async () => {
    await change(manager, { setting: "season.activated", value: "활성" });
    expect((await Season(EVAL_ACADEMY).findById(season._id).lean()).isActivated).toBe(true);
    expect((await Registration(EVAL_ACADEMY).findOne({ season: season._id }).lean()).isActivated).toBe(true);
    const tool = getTool("change_setting");
    const plan = await tool.propose(ctxOf(manager), { setting: "season.activated", value: "비활성" });
    expect(plan.summary).toContain("교사·학생이 이 학기를 쓰지 못합니다");
  });
});

describe("활동 화면과 같은 저장 규칙", () => {
  it("복수 응답을 끄면 필수 회차 수를 비운다(화면과 같이 서버가 다시 센다)", async () => {
    const form = await AltForm(EVAL_ACADEMY).create({
      board: board._id,
      school: schoolId,
      title: "필수 회차 확인",
      creator: teacher._id,
      settings: { requiredMode: true, allowMultipleResponses: true, requiredResponseCount: 3 },
    });
    await change(teacher, { setting: "activity.allowMultipleResponses", value: "끄기", target: String(form._id) });
    const saved = await AltForm(EVAL_ACADEMY).findById(form._id).lean();
    expect(saved.settings.allowMultipleResponses).toBe(false);
    expect(saved.settings.requiredResponseCount).toBeUndefined();
  });
});
