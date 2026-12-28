/**
 * 학교 AI 권한·스킬 자료(#1159 P1-5): 학교 관리 「AI」 탭과 같은 컨트롤러로 저장하고, 카드에 바뀌는 것을 적는다.
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import tool from "../defs/manageSchoolAi.tool.js";

const manager = { _id: "u1", userId: "boss", academyId: "acad", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
const member = { ...manager, schools: [{ school: "s1", schoolAuth: "member" }] };

const REGS = [
  { user: "u2", userId: "kim01", userName: "김선생", role: "teacher" },
  { user: "u3", userId: "lee01", userName: "이학생", role: "student" },
  { user: "u4", userId: "park01", userName: "박동명", role: "student" },
  { user: "u5", userId: "park02", userName: "박동명", role: "teacher" },
];
const ITEMS = [
  { _id: "i1", title: "수업 설계 지침", skillTags: ["syllabus-draft"] },
  { _id: "i2", title: "학교 교육계획서", skillTags: [] },
  { _id: "i3", title: "평가 기준표", skillTags: ["evaluation-draft"] },
];

const school = (aiConfig) => ({ _id: "s1", schoolName: "햇살중", aiConfig });

const setup = (data, { user = manager, alterOn = true } = {}) => {
  const calls = [];
  const ctx = {
    user,
    academyId: "acad",
    school: { _id: "s1" },
    seasonId: "season1",
    deps: {
      loadSchool: async () => JSON.parse(JSON.stringify(data)),
      loadOfficialItems: async () => ITEMS,
      loadSeasonRegistrations: async () => REGS,
      academyAlterOn: async () => alterOn,
      schoolControllers: {
        updateAiConfig: async (req, res) => {
          calls.push([req.params._id, req.body]);
          data.aiConfig = data.aiConfig || { permission: { teacher: false, student: false, exceptions: [] }, skills: {} };
          if (req.body.permission) data.aiConfig.permission = req.body.permission;
          if (req.body.skills) data.aiConfig.skills = { ...data.aiConfig.skills, ...req.body.skills };
          return res.status(200).send({ aiConfig: data.aiConfig });
        },
      },
    },
  };
  return { ctx, calls };
};

const run = async (ctx, input) => {
  const card = await tool.propose(ctx, input);
  expectCardSaid(card, "manage_school_ai");
  if (card.error || card.read) return { card };
  const done = await tool.commit(ctx, card.input, { pin: card.pin });
  const verified = await tool.verify(ctx, card.input, done);
  return { card, done, verified };
};

const configured = () => school({ permission: { teacher: true, student: false, exceptions: [] }, skills: { chat: { instructions: "", libraryItemIds: [] } } });

describe("manage_school_ai", () => {
  test("학생 기본 허용: 화면처럼 권한 전체를 저장하고, 학생 모드가 필요하다는 것을 카드에 적는다", async () => {
    const data = configured();
    const { ctx, calls } = setup(data);
    const { card, done, verified } = await run(ctx, { action: "set_role", audience: "student", allowed: true });
    expect(card.summary).toBe("학생 역할 기본값을 비허용 → 허용으로 바꿉니다.");
    expect(card.card.note).toContain("학생 모드");
    expect(card.card.note).not.toContain("학기 AI 권한을 따릅니다");
    expect(calls).toEqual([["s1", { permission: { teacher: true, student: true, member: false, exceptions: [] } }]]);
    expect(done.summary).toBe("학생 역할 기본값을 허용으로 바꿨습니다.");
    expect(verified).toEqual({ ok: true });
  });

  test("사람별 예외: 이번 학기 등록에서 찾아 허용 예외를 넣고, 지우면 역할 기본값으로 돌아간다", async () => {
    const data = configured();
    const { ctx, calls } = setup(data);
    const { card } = await run(ctx, { action: "set_people", people: ["이학생"], allowed: true });
    expect(card.summary).toBe("이학생(lee01, 학생)을 AI 예외 허용으로 지정합니다.");
    expect(calls[0][1].permission.exceptions).toEqual([{ user: "u3", userId: "lee01", userName: "이학생", isAllowed: true }]);
    expect((await tool.propose(ctx, { action: "set_people", people: ["lee01"], allowed: true })).read).toBe(true);
    await run(ctx, { action: "remove_people", people: ["이학생"] });
    expect(calls[1][1].permission.exceptions).toEqual([]);
  });

  test("같은 이름이 둘이면 묻고, 등록에 없는 사람은 카드를 만들지 않는다", async () => {
    const { ctx, calls } = setup(configured());
    expect((await tool.propose(ctx, { action: "set_people", people: ["박동명"], allowed: false })).summary).toContain("이름이 여럿입니다");
    expect((await tool.propose(ctx, { action: "set_people", people: ["최없음"], allowed: false })).summary).toContain("이번 학기 등록에 「최없음」 사람이 없습니다");
    expect(calls).toEqual([]);
  });

  test("교사 기본값을 끄면 요청한 관리자 본인도 못 쓰게 된다고 적는다", async () => {
    const { ctx } = setup(configured());
    const card = await tool.propose(ctx, { action: "set_role", audience: "teacher", allowed: false });
    expect(card.card.note).toContain("요청한 관리자 본인도 Alter를 쓸 수 없게 됩니다");
  });

  test("학교 AI 설정이 비어 있으면 저장하면 학기 AI 권한 대신 학교 설정을 따른다고 적는다", async () => {
    const { ctx } = setup(school(undefined));
    const card = await tool.propose(ctx, { action: "set_role", audience: "teacher", allowed: false });
    expect(card.card.note).toContain("학기 AI 권한 대신 이 학교 설정을 따릅니다");
    expect((await tool.propose(ctx, { action: "show" })).summary).toContain("학기 AI 권한을 따릅니다");
  });

  test("스킬 연결: 그 스킬 태그가 있거나 태그 없는 학교 공식 항목만 연결하고, 지침은 그대로 둔다", async () => {
    const data = school({ permission: { teacher: true, student: false, exceptions: [] }, skills: { "syllabus-draft": { instructions: "기존 지침", libraryItemIds: ["i2"] } } });
    const { ctx, calls } = setup(data);
    const { card, verified } = await run(ctx, { action: "link", skill: "syllabus-draft", items: ["수업 설계"] });
    expect(card.summary).toBe("수업 스킬에 「수업 설계 지침」 항목을 연결합니다.");
    expect(calls[0][1]).toEqual({ skills: { "syllabus-draft": { instructions: "기존 지침", libraryItemIds: ["i2", "i1"] } } });
    expect(verified).toEqual({ ok: true });
    const other = await tool.propose(ctx, { action: "link", skill: "syllabus-draft", items: ["평가 기준표"] });
    expect(other.summary).toContain("「평가 기준표」 항목을 찾지 못했습니다");
    const unlinked = await run(ctx, { action: "unlink", skill: "syllabus-draft", items: ["학교 교육계획서"] });
    expect(unlinked.card.card.fields.find((f) => f.label === "바뀐 뒤").value).toBe("수업 설계 지침");
  });

  test("턴 앞 미리 읽기: 관리자면 지금 설정을 싣고, 관리자가 아니면 싣지 않는다(newtools r11 sai-student-on)", async () => {
    const note = await tool.preread(setup(configured()).ctx, "학생들도 Alter 쓰게 해 줘");
    expect(note).toContain("[학교 AI 지금 설정");
    expect(note).toContain("show action을 부르지 마세요");
    expect(await tool.preread(setup(configured(), { user: member }).ctx, "학생들도 Alter 쓰게 해 줘")).toBe("");
  });

  test("관리자가 아니거나 학원 Alter가 꺼져 있으면 읽지도 바꾸지도 않고, 카드 뒤 설정이 바뀌면 저장하지 않는다", async () => {
    expect((await tool.propose(setup(configured(), { user: member }).ctx, { action: "show" })).summary).toBe("학교 AI 권한과 스킬 자료는 그 학교 관리자만 바꿀 수 있습니다.");
    expect((await tool.propose(setup(configured(), { alterOn: false }).ctx, { action: "show" })).summary).toContain("Alter가 꺼져");
    const data = configured();
    const { ctx, calls } = setup(data);
    const card = await tool.propose(ctx, { action: "set_role", audience: "student", allowed: true });
    data.aiConfig.permission.exceptions.push({ user: "u2", userId: "kim01", userName: "김선생", isAllowed: false });
    await expect(tool.commit(ctx, card.input, { pin: card.pin })).rejects.toMatchObject({ status: 409 });
    expect(calls).toEqual([]);
  });
});
