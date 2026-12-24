/**
 * 학교 기록 양식 관리(#1159 P0-1): 이 학교 학교 관리자만, 화면과 같은 컨트롤러(schools.updateFormArchive·restoreFormArchive)로.
 * 목록 전체를 바꾸는 저장이라 카드의 지문(pin)이 달라지면 멈추고, 학생 기록이 붙은 이름은 바꾸지 않는다.
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import tool from "../defs/manageRecordForm.tool.js";
import { canManageRecordForm, canManageRecordForms } from "../../policy/recordFormAccess.js";
import { chainedPins } from "../lib/batchPins.js";

const S1 = "s1";
const admin = { _id: "a0", academyId: "acad", auth: "admin", schools: [] };
const manager = { _id: "m1", academyId: "acad", auth: "member", schools: [{ school: S1, schoolAuth: "manager" }] };
const otherManager = { _id: "m2", academyId: "acad", auth: "member", schools: [{ school: "s2", schoolAuth: "manager" }] };
const member = { _id: "t1", academyId: "acad", auth: "member", schools: [{ school: S1, schoolAuth: "member" }] };

const freshSchool = () => ({
  _id: S1,
  formArchive: [
    {
      label: "진로 희망",
      dataType: "object",
      fields: [
        { label: "희망 직업", type: "input" },
        { label: "사유", type: "input" },
      ],
      authTeacher: "viewAndEditMyStudents",
      authStudent: "undefined",
      authManager: "viewAndEdit",
    },
    {
      label: "봉사 활동",
      dataType: "array",
      fields: [
        { label: "날짜", type: "input" },
        { label: "시간", type: "input-number", total: true },
      ],
      authTeacher: "viewAndEditStudents",
      authStudent: "view",
      authManager: "viewAndEdit",
    },
  ],
  deletedFormArchive: [{ label: "독서", dataType: "array", fields: [{ label: "제목" }], deletedAt: "2026-12-01" }],
});

/** 학생 기록 수: "항목" 또는 "항목/칸" → 그 값이 있는 기록 수. */
const COUNTS = { "진로 희망": 3, "진로 희망/희망 직업": 2, 독서: 4 };

/** 화면 컨트롤러 대역: 받은 값을 적고 학교를 실제로 바꿔 다시 읽기에 보이게 한다. */
const fakeSchools = (school, calls) => ({
  updateFormArchive: async (req, res) => {
    calls.push(["update", req.user?._id, req.params, req.body]);
    const labels = req.body.formArchive.map((item) => item.label);
    const gone = school.formArchive.filter((item) => !labels.includes(item.label));
    school.deletedFormArchive.push(...gone.map((item) => ({ ...item, deletedAt: "now" })));
    school.formArchive = req.body.formArchive;
    return res.status(200).send({ formArchive: school.formArchive });
  },
  restoreFormArchive: async (req, res) => {
    calls.push(["restore", req.user?._id, req.params]);
    const label = decodeURIComponent(req.params.label);
    const idx = school.deletedFormArchive.findIndex((item) => item.label === label);
    if (idx === -1) return res.status(404).send({ message: "DELETEDFORMARCHIVE_NOT_FOUND" });
    const [item] = school.deletedFormArchive.splice(idx, 1);
    school.formArchive.push(item);
    return res.status(200).send({ formArchive: school.formArchive, deletedFormArchive: school.deletedFormArchive });
  },
  removeFormArchive: async (req, res) => {
    calls.push(["purge", req.user?._id, req.params]);
    const label = decodeURIComponent(req.params.label);
    const idx = school.deletedFormArchive.findIndex((item) => item.label === label);
    if (idx === -1) return res.status(404).send({ message: "DELETEDFORMARCHIVE_NOT_FOUND" });
    school.deletedFormArchive.splice(idx, 1);
    return res.status(200).send({ deletedFormArchive: school.deletedFormArchive });
  },
});

const setup = (user = manager) => {
  const school = freshSchool();
  const calls = [];
  const ctx = {
    user,
    academyId: "acad",
    school: { _id: S1 },
    deps: {
      loadRecordFormSchool: async () => school,
      countRecords: async (item, field) => COUNTS[field ? `${item}/${field}` : item] ?? 0,
      schoolControllers: fakeSchools(school, calls),
    },
  };
  return { school, calls, ctx };
};

describe("manage_record_form(#1159 P0-1)", () => {
  test("화면 라우트(isAdManager + requireSchoolManagerParam)와 같이 그 학교 학교 관리자만 고친다", () => {
    expect(canManageRecordForms(manager)).toBe(true);
    expect(canManageRecordForm(manager, S1)).toBe(true);
    expect(canManageRecordForm(admin, S1)).toBe(true);
    expect(canManageRecordForm(otherManager, S1)).toBe(false);
    expect(canManageRecordForms(member)).toBe(false);
    expect(canManageRecordForm(member, S1)).toBe(false);
    expect(canManageRecordForm(manager, "")).toBe(false);
    expect(canManageRecordForm(undefined, S1)).toBe(false);
  });

  test("학교 관리자가 아니면 카드를 만들지 못하고, 저장도 다시 막힌다", async () => {
    for (const user of [member, otherManager]) {
      const { ctx } = setup(user);
      const out = await tool.propose(ctx, { action: "list" });
      expect(out.error).toBe("FORBIDDEN");
      expect(out.summary).toContain("학교 관리자만");
    }
    const { ctx, calls } = setup(member);
    await expect(tool.commit(ctx, { action: "archive", item: "진로 희망" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(calls).toEqual([]);
  });

  test("list는 카드 없이 항목·칸·권한·휴지통을 읽어 준다", async () => {
    const { ctx } = setup();
    const out = await tool.propose(ctx, { action: "list" });
    expect(out).toEqual({
      read: true,
      summary:
        "기록 항목 2개: 「진로 희망」 단일, 희망 직업(글), 사유(글); 관리자 조회·수정, 교사 담당 학생 조회·수정, 학생 없음 / 「봉사 활동」 누적, 날짜(글), 시간(숫자); 관리자 조회·수정, 교사 모든 학생 조회·수정, 학생 자기 기록 조회. 저장된 기록(학교 전체 학생 기록에서 코드가 셈, 값이 빈 기록은 뺌): 「진로 희망」 학생 3명, 「봉사 활동」 없음. 학생별 수는 get_student_records(student 「전체」, item 항목 이름). 휴지통 1개: 「독서」.",
    });
  });

  test("list의 이름 조건은 코드가 거르고, 맞는 것이 없으면 전체 이름만 적고 표를 그리지 말라고 한다(#1180)", async () => {
    const { ctx } = setup();
    const none = await tool.propose(ctx, { action: "list", item: "피클 시험" });
    expect(none.read).toBe(true);
    expect(none.summary).toContain("이름에 「피클 시험」이 들어간 기록 항목은 없습니다(전체 2개: 「진로 희망」, 「봉사 활동」)");
    expect(none.summary).toContain("표로 그리지 말고");
    expect(none.summary).not.toContain("희망 직업");
    const hit = await tool.propose(ctx, { action: "list", item: "봉사활동" });
    expect(hit.summary).toContain("이름에 「봉사활동」이 들어간 기록 항목 1개 / 전체 2개: 「봉사 활동」.");
    expect(hit.summary).toContain("날짜(글), 시간(숫자)");
    expect(hit.summary).not.toContain("진로 희망");
  });

  test("새 항목 카드는 형식·칸·권한을 적고, 저장은 목록 전체를 화면과 같은 모양으로 보낸 뒤 다시 읽어 확인한다", async () => {
    const { ctx, calls, school } = setup();
    const data = { action: "add_item", item: "상담 기록", fields: [{ label: "날짜" }, { label: "내용" }], teacherAccess: "viewAndEditMyStudents" };
    const plan = await tool.propose(ctx, data);
    expectCardSaid(plan, "manage_record_form");
    expect(plan.summary).toBe("새 기록 항목 「상담 기록」을 만듭니다(누적, 날짜(글), 내용(글); 관리자 없음, 교사 담당 학생 조회·수정, 학생 없음).");
    const done = await tool.commit(ctx, plan.input, { pin: plan.pin });
    expect(calls).toHaveLength(1);
    const [kind, who, params, body] = calls[0];
    expect([kind, who, params]).toEqual(["update", "m1", { _id: S1 }]);
    expect(body.formArchive.map((item) => item.label)).toEqual(["진로 희망", "봉사 활동", "상담 기록"]);
    expect(body.formArchive[2]).toEqual({
      label: "상담 기록",
      dataType: "array",
      fields: [
        { label: "날짜", type: "input", options: [], runningTotal: false, total: false },
        { label: "내용", type: "input", options: [], runningTotal: false, total: false },
      ],
      authTeacher: "viewAndEditMyStudents",
      authStudent: "undefined",
      authParent: "undefined",
      authManager: "undefined",
    });
    // 바꾸지 않은 항목의 칸·합산 설정은 그대로 간다.
    expect(body.formArchive[1].fields[1]).toEqual({ label: "시간", type: "input-number", options: [], runningTotal: false, total: true });
    expect(done.summary).toBe("새 기록 항목 「상담 기록」을 만들었습니다(누적, 날짜(글), 내용(글); 관리자 없음, 교사 담당 학생 조회·수정, 학생 없음).");
    expect(done.refresh).toBe("recordForm");
    // 바로가기는 만든 항목의 편집 창을 바로 연다(?item=, 화면 useOpenItemFromUrl).
    expect(done.links).toEqual([{ kind: "page", title: "「상담 기록」 기록 항목 열기", path: `/admin/schools/s1?item=${encodeURIComponent("상담 기록")}#기록` }]);
    expect(await tool.verify(ctx, plan.input, done)).toEqual({ ok: true });
    school.formArchive = school.formArchive.slice(0, 2);
    expect(await tool.verify(ctx, plan.input, done)).toEqual({ ok: false, note: "기록 양식이 저장한 내용과 다릅니다." });
  });

  test("이미 있는 이름이나 휴지통에 있는 이름으로는 새 항목을 만들지 않는다", async () => {
    const { ctx } = setup();
    const same = await tool.propose(ctx, { action: "add_item", item: "진로 희망" });
    expect(same.error).toBe("INVALID_INPUT");
    expect(same.summary).toContain("「진로 희망」은 이미 있는 항목입니다");
    const trashed = await tool.propose(ctx, { action: "add_item", item: "독서" });
    expect(trashed.summary).toBe("휴지통에 같은 이름의 항목 「독서」가 있어 새로 만들 수 없습니다. 복원(restore)하거나 다른 이름을 쓰세요.");
  });

  test("카드를 만든 뒤 남이 목록을 고쳤으면 저장하지 않는다", async () => {
    const { ctx, calls, school } = setup();
    const plan = await tool.propose(ctx, { action: "add_item", item: "상담 기록" });
    school.formArchive.push({ label: "다른 사람이 만든 항목", dataType: "array", fields: [] });
    await expect(tool.commit(ctx, plan.input, { pin: plan.pin })).rejects.toMatchObject({ code: "CHANGED_SINCE_CARD" });
    expect(calls).toEqual([]);
  });

  test("한 카드의 칸 더하기와 권한 바꾸기는 둘째가 첫째 저장 뒤 목록으로 다시 계획해 둘 다 남는다(#1196)", async () => {
    const { ctx, school } = setup();
    const add = await tool.propose(ctx, { action: "add_fields", item: "봉사 활동", fields: [{ label: "비고", type: "input-number" }] });
    const access = await tool.propose(ctx, { action: "set_access", item: "봉사 활동", studentAccess: "viewAndEdit" });
    expect(add.pin).toBe(access.pin);
    await tool.commit(ctx, add.input, { pin: add.pin });
    // 같은 카드의 둘째는 확인 카드 실행(writeConfirm chainedPins)이 지문 대조를 건너뛰고 부른다.
    await expect(tool.commit(ctx, access.input, { pin: access.pin })).rejects.toMatchObject({ code: "CHANGED_SINCE_CARD" });
    await tool.commit(ctx, access.input, { pin: undefined });
    const item = school.formArchive.find((one) => one.label === "봉사 활동");
    expect(item.fields.map((one) => one.label)).toEqual(["날짜", "시간", "비고"]);
    expect(item.authStudent).toBe("viewAndEdit");
  });

  test("학생 기록이 있는 항목은 이름을 바꾸지 않고, 기록이 없으면 바꾼다", async () => {
    const { ctx } = setup();
    const refused = await tool.propose(ctx, { action: "rename_item", item: "진로 희망", name: "진로" });
    expect(refused.error).toBe("INVALID_INPUT");
    expect(refused.summary).toContain("「진로 희망」에는 학생 3명의 기록이 있어 이름을 바꾸지 않았습니다");
    const plan = await tool.propose(ctx, { action: "rename_item", item: "봉사 활동", name: "봉사" });
    expect(plan.summary).toBe("기록 항목 「봉사 활동」의 이름을 「봉사」로 바꿉니다. 이 항목에는 아직 학생 기록이 없습니다. 옛 이름은 휴지통에 남아 다시 쓸 수 없습니다.");
    const trashName = await tool.propose(ctx, { action: "rename_item", item: "봉사 활동", name: "독서" });
    expect(trashName.summary).toBe("휴지통에 「독서」가 있어 그 이름은 쓸 수 없습니다.");
  });

  test("학생에게 여는 권한 카드는 지금 기록이 있는 학생 수를 적는다", async () => {
    const { ctx, calls } = setup();
    const plan = await tool.propose(ctx, { action: "set_access", item: "진로 희망", studentAccess: "view" });
    expect(plan.summary).toBe(
      "기록 항목 「진로 희망」의 권한을 바꿉니다: 학생 없음 → 자기 기록 조회. 이 학교 학생에게 자기 기록으로 이 항목이 보이게 됩니다(지금 기록이 있는 학생 3명)."
    );
    const done = await tool.commit(ctx, plan.input, { pin: plan.pin });
    expect(calls[0][3].formArchive[0].authStudent).toBe("view");
    expect(done.summary.startsWith("기록 항목 「진로 희망」의 권한을 바꿨습니다")).toBe(true);
    const same = await tool.propose(ctx, { action: "set_access", item: "진로 희망", studentAccess: "view" });
    expect(same.read).toBe(true);
  });

  test("교사 「보기만」 권한도 고를 수 있고, 넓어질 때만 알린다", async () => {
    const { ctx, calls } = setup();
    const widen = await tool.propose(ctx, { action: "set_access", item: "진로 희망", teacherAccess: "viewStudents" });
    expect(widen.summary).toBe(
      "기록 항목 「진로 희망」의 권한을 바꿉니다: 교사 담당 학생 조회·수정 → 모든 학생 조회만. 그 학기에 교사로 등록된 선생님 모두가 이 학교 학생 전부의 이 항목을 볼 수 있게 됩니다."
    );
    const narrow = await tool.propose(ctx, { action: "set_access", item: "봉사 활동", teacherAccess: "viewMyStudents" });
    expect(narrow.summary).toBe("기록 항목 「봉사 활동」의 권한을 바꿉니다: 교사 모든 학생 조회·수정 → 담당 학생 조회만.");
    await tool.commit(ctx, narrow.input, { pin: narrow.pin });
    expect(calls[0][3].formArchive[1].authTeacher).toBe("viewMyStudents");
  });

  test("칸 더하기는 항목의 데이터 형식에 맞는 칸만 받는다", async () => {
    const { ctx } = setup();
    const plan = await tool.propose(ctx, { action: "add_fields", item: "봉사 활동", fields: [{ label: "장소" }] });
    expect(plan.summary).toBe("기록 항목 「봉사 활동」에 칸 1개를 더합니다: 장소(글). 기존 칸과 학생 기록은 그대로입니다.");
    const number = await tool.propose(ctx, { action: "add_fields", item: "진로 희망", fields: [{ label: "점수", type: "input-number" }] });
    expect(number.summary).toBe("단일 항목의 칸은 글·파일·사진만 됩니다(칸 점수).");
    const dup = await tool.propose(ctx, { action: "add_fields", item: "봉사 활동", fields: [{ label: "날짜" }] });
    expect(dup.summary).toBe("칸 이름이 겹칩니다: 날짜. 다른 이름을 쓰세요.");
    const select = await tool.propose(ctx, { action: "add_fields", item: "봉사 활동", fields: [{ label: "분류", type: "select" }] });
    expect(select.summary).toBe("선택 칸 분류에 넣을 선택지를 options로 주세요.");
  });

  test("값이 있는 칸의 이름은 바꾸지 않고, 값이 없는 칸이나 설정은 바꾼다", async () => {
    const { ctx } = setup();
    const refused = await tool.propose(ctx, { action: "change_field", item: "진로 희망", field: "희망 직업", change: { name: "직업" } });
    expect(refused.summary).toContain("칸 희망 직업에 값이 있는 학생 기록이 2개라 칸 이름을 바꾸지 않았습니다");
    const renamed = await tool.propose(ctx, { action: "change_field", item: "진로 희망", field: "사유", change: { name: "이유" } });
    expect(renamed.summary).toBe("기록 항목 「진로 희망」의 칸 사유를 바꿉니다: 이름 사유 → 이유.");
    const total = await tool.propose(ctx, { action: "change_field", item: "봉사 활동", field: "시간", change: { runningTotal: true } });
    expect(total.summary).toBe("기록 항목 「봉사 활동」의 칸 시간을 바꿉니다: 누계합산 켬.");
  });

  test("칸 빼기는 보이지 않게 될 기록 값 수를 적는다", async () => {
    const { ctx, calls } = setup();
    const plan = await tool.propose(ctx, { action: "remove_fields", item: "진로 희망", fieldNames: ["희망 직업", "사유"] });
    expect(plan.summary).toBe(
      "기록 항목 「진로 희망」에서 칸 2개를 뺍니다: 희망 직업, 사유. 이 칸에 들어 있던 학생 기록 값 2개는 지워지지 않지만 보이지 않게 되고, 같은 이름으로 칸을 다시 만들면 다시 보입니다."
    );
    await tool.commit(ctx, plan.input, { pin: plan.pin });
    expect(calls[0][3].formArchive[0].fields).toEqual([]);
    const unknown = await tool.propose(ctx, { action: "remove_fields", item: "봉사 활동", fieldNames: ["없는칸"] });
    expect(unknown.summary).toBe("「봉사 활동」에 없는 칸입니다: 없는칸. 지금 칸: 날짜(글), 시간(숫자).");
  });

  test("휴지통 보내기는 기록이 지워지지 않는다고 학생 수와 함께 적고, 목록에서만 뺀다", async () => {
    const { ctx, calls, school } = setup();
    const plan = await tool.propose(ctx, { action: "archive", item: "진로 희망" });
    expect(plan.summary).toBe(
      "기록 항목 「진로 희망」을 휴지통으로 옮깁니다. 이 항목에 기록이 있는 학생 3명의 기록은 지워지지 않지만, 휴지통에 있는 동안 기록 화면에 보이지 않습니다. 복원하면 다시 보이고, 그동안 같은 이름으로 새 항목을 만들 수 없습니다."
    );
    const done = await tool.commit(ctx, plan.input, { pin: plan.pin });
    expect(calls[0][3].formArchive.map((item) => item.label)).toEqual(["봉사 활동"]);
    expect(school.deletedFormArchive.map((item) => item.label)).toEqual(["독서", "진로 희망"]);
    expect(done.summary.startsWith("기록 항목 「진로 희망」을 휴지통으로 옮겼습니다.")).toBe(true);
    expect(await tool.verify(ctx, plan.input, done)).toEqual({ ok: true });
    const again = await tool.propose(ctx, { action: "archive", item: "진로 희망" });
    expect(again.summary).toBe("「진로 희망」은 휴지통에 있습니다. 먼저 복원(restore)해야 고칠 수 있습니다.");
  });

  test("복원은 화면의 복원 API를 부르고, 다시 읽어 목록에 돌아왔는지 본다", async () => {
    const { ctx, calls } = setup();
    const plan = await tool.propose(ctx, { action: "restore", item: "독서" });
    expect(plan.summary).toBe("휴지통의 기록 항목 「독서」를 다시 목록으로 복원합니다(누적, 칸 1개). 이 항목에 남아 있던 학생 기록 4명분이 다시 보입니다.");
    const done = await tool.commit(ctx, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["restore", "m1", { _id: S1, label: encodeURIComponent("독서") }]]);
    expect(done.summary).toBe("기록 항목 「독서」를 휴지통에서 복원했습니다.");
    expect(done.refresh).toBe("recordForm");
    expect(await tool.verify(ctx, plan.input, done)).toEqual({ ok: true });
    const none = await tool.propose(ctx, { action: "restore", item: "없는 항목" });
    expect(none.summary).toBe("휴지통에 그 이름의 항목이 없습니다. 휴지통: 없음.");
  });

  test("완전 삭제(#1159): 카드에 지워질 학생 기록 수를 적고, 누른 뒤 휴지통에서 지운다", async () => {
    const { ctx, calls, school } = setup();
    const plan = await tool.propose(ctx, { action: "purge", item: "독서" });
    expect(plan.summary).toBe("기록 항목 「독서」를 휴지통에서 완전히 지웁니다. 이 항목에 기록이 있는 학생 4명의 기록이 함께 지워집니다. 되돌릴 수 없습니다.");
    expect(plan.card).toMatchObject({ danger: true, fields: expect.arrayContaining([{ label: "함께 지워지는 기록", value: "학생 4명", i18n: { value: { key: "say.value.students", params: { n: 4 } } } }]) });
    expect(calls).toEqual([]);
    const done = await tool.commit(ctx, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["purge", "m1", { _id: S1, label: encodeURIComponent("독서") }]]);
    expect(done.summary).toBe("기록 항목 「독서」를 완전히 지웠습니다(학생 4명의 기록 포함).");
    expect(school.deletedFormArchive).toEqual([]);
    expect(await tool.verify(ctx, plan.input, done)).toEqual({ ok: true });
  });

  test("목록에 있는 항목의 완전 삭제는 휴지통으로 옮긴 뒤 지우고, 카드 뒤 기록이 늘면 멈춘다", async () => {
    const { ctx, calls } = setup();
    const plan = await tool.propose(ctx, { action: "purge", item: "진로 희망" });
    expect(plan.summary).toContain("목록에 있는 항목이라 휴지통으로 옮긴 뒤 곧바로 완전히 지웁니다. 이 항목에 기록이 있는 학생 3명");
    const grown = { ...ctx, deps: { ...ctx.deps, countRecords: async () => 5 } };
    await expect(tool.commit(grown, plan.input, { pin: plan.pin })).rejects.toThrow("카드를 만든 뒤 기록 양식이 바뀌었습니다");
    expect(calls).toEqual([]);
    await tool.commit(ctx, plan.input, { pin: plan.pin });
    expect(calls.map((one) => one[0])).toEqual(["update", "purge"]);
    expect(calls[0][3].formArchive.map((item) => item.label)).toEqual(["봉사 활동"]);
    const none = await tool.propose(ctx, { action: "purge", item: "없는 항목" });
    expect(none.summary).toContain("목록에도 휴지통에도 없습니다");
  });

  test("한 카드의 「휴지통으로」+「완전 삭제」는 잇는 지문이 같아 둘째가 지금 상태로 지운다(#1484)", async () => {
    const { ctx, calls, school } = setup();
    const archive = await tool.propose(ctx, { action: "archive", item: "진로 희망" });
    const purge = await tool.propose(ctx, { action: "purge", item: "진로 희망" });
    expect(purge.pin).not.toBe(archive.pin);
    const pins = chainedPins();
    const first = { toolName: "manage_record_form", pin: archive.pin };
    const second = { toolName: "manage_record_form", pin: purge.pin };
    expect(pins.of(second)).toBe(purge.pin);
    pins.after(first, { ok: true, result: await tool.commit(ctx, archive.input, { pin: pins.of(first) }) });
    expect(pins.of(second)).toBeUndefined();
    await tool.commit(ctx, purge.input, { pin: pins.of(second) });
    expect(calls.map((one) => one[0])).toEqual(["update", "purge"]);
    expect([...school.formArchive, ...school.deletedFormArchive].some((item) => item.label === "진로 희망")).toBe(false);
  });

  test("완전 삭제는 남의 학교 관리자에게 카드를 만들지 않고, 학교 관리자 채팅 턴에만 실린다", async () => {
    const { ctx } = setup(otherManager);
    expect((await tool.propose(ctx, { action: "purge", item: "독서" })).error).toBe("FORBIDDEN");
    expect(tool.input.safeParse({ action: "remove", item: "독서" }).success).toBe(false);
    expect(tool.description).toContain("완전 삭제(학생 기록까지 지움");
    expect(tool.include({ schoolUserReader: true, mode: "chat" })).toBe(true);
    // 학생 기록 갈래가 열린 턴에만(admin-tools r7)
    expect(tool.include({ schoolUserReader: true, mode: "chat", work: ["record"] })).toBe(true);
    expect(tool.include({ schoolUserReader: true, mode: "chat", work: ["form"] })).toBe(false);
    expect(tool.include({ schoolUserReader: true, mode: "schedule" })).toBe(false);
    expect(tool.include({ schoolUserReader: false, mode: "chat" })).toBe(false);
    expect(tool.include({})).toBe(false);
  });

  test("항목·칸 이름에 마침표나 $는 받지 않는다(학생 기록 키가 깨지지 않게)", () => {
    expect(tool.input.safeParse({ action: "add_item", item: "a.b" }).success).toBe(false);
    // 목록에 없는 칸 종류는 거절하지 않고 기본(글)으로 둔다(admin-tools r1 rf-add).
    const loose = tool.input.safeParse({ action: "add_item", item: "독서 기록", fields: [{ label: "읽은 날짜", type: "date" }, { label: "쪽수", type: "input-number" }] });
    expect(loose.success).toBe(true);
    expect(loose.data.fields.map((f) => f.type)).toEqual([undefined, "input-number"]);
    expect(tool.input.safeParse({ action: "add_item", item: "$x" }).success).toBe(false);
    expect(tool.input.safeParse({ action: "add_item", item: "진로 희망 2" }).success).toBe(true);
  });
});

describe("manage_record_form 턴 앞 미리 읽기", () => {
  test("따옴표 이름이 없어도 목록을 싣는다(학생 기록 갈래 턴에만 실리는 도구, admin-tools r7)", async () => {
    const { ctx } = setup();
    const note = await tool.preread(ctx, "우리 학교 기록 양식에 어떤 항목이 있는지 보여 줘");
    expect(note).toContain("[학교 기록 양식 항목(코드가 턴 앞에 미리 읽음)]");
    expect(note).not.toContain("[코드 대조]");
  });
  test("따옴표 이름이 있으면 목록과 없는 이름 대조를 싣는다", async () => {
    const { ctx } = setup();
    const note = await tool.preread(ctx, "기록 양식에서 '[측정] 없는 항목'을 완전히 지워 줘");
    expect(note).toContain("[학교 기록 양식 항목(코드가 턴 앞에 미리 읽음)]");
    expect(note).toContain("「[측정] 없는 항목」");
    expect(note).toContain("도구를 부르지 말고 없다고 답합니다");
    expect(note).toContain("add_item action으로 바로 확인 카드를 내세요");
    // 만들 수 있는지 묻는 말도 카드로 답한다(#1159 47R ④: 「직접 만들 수 있습니다」로 끝남).
    expect(note).toContain("만들 수 있는지 묻는 말");
  });
  test("학교 관리자가 아니면 빈 글", async () => {
    const { ctx } = setup(member);
    expect(await tool.preread(ctx, "'독서' 항목 지워 줘")).toBe("");
  });
});
