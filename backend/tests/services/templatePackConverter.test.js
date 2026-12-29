/**
 * 꾸러미 변환기와 적용 계획(#2791). DB 없이 본다. 저장·권한·적용은 templatePackDb.test.js가 본다.
 */
import { exportForTransfer, importFromTransfer } from "../../src/services/templateConverter/index.js";
import { SCHOOL_ID_PLACEHOLDER } from "../../src/services/templateConverter/adminForm.js";
import { SKIP_REASONS, packFormAltTitle, partsOf, planPackApply } from "../../src/services/templatePackPlan.js";
import { PACK_PARTS, TEMPLATE_KINDS } from "../../src/constants/templates.js";
import { adminForms, packFile, printPathsOf } from "../fixtures/templatePackSample.js";

const codeOf = (run) => {
  try {
    run();
    return null;
  } catch (err) {
    return err.isConverterError ? err.code : `not a converter error: ${err.message}`;
  }
};
const recordForm = (extra = {}) => ({ ...packFile().formArchive[0], ...extra });
const evaluationItem = (extra = {}) => ({ ...packFile().formEvaluation[3], ...extra });

describe("기록 양식 변환", () => {
  test("이슈가 준 파일 모양을 그대로 받고, 빠진 권한은 기본값이 된다", () => {
    const items = packFile().formArchive.map((item) => importFromTransfer("formArchive", item));
    expect(items.map((item) => item.label)).toEqual(["학적 등록", "인적 사항", "창의적 체험활동"]);
    expect(items[0]).toMatchObject({ dataType: "array", authStudent: "view", authTeacher: "undefined", authParent: "undefined", authManager: "undefined" });
    expect(items[0].fields[0]).toEqual({ label: "학년", type: "select", options: ["1학년", "2학년", "3학년"], runningTotal: false, total: false });
    expect(items[2].fields[2]).toMatchObject({ label: "시간", type: "input-number", total: true });
  });

  test("내보내면 정의만 남는다: 기본값과 모르는 키(번호·삭제 시각)를 싣지 않는다", () => {
    const stored = { _id: "x", deletedAt: "2031-01-01", label: "독서", dataType: "array", authTeacher: "viewAndEditMyStudents", fields: [{ _id: "y", label: "책", type: "input", options: [], total: false, runningTotal: false }] };
    expect(exportForTransfer("formArchive", stored, "template")).toEqual({
      label: "독서",
      dataType: "array",
      fields: [{ label: "책", type: "input" }],
      authTeacher: "viewAndEditMyStudents",
      authStudent: "undefined",
      authParent: "undefined",
      authManager: "undefined",
    });
    expect(codeOf(() => exportForTransfer("formArchive", stored, "file"))).toBe("UNKNOWN_PURPOSE");
  });

  test.each([
    ["모르는 칸 종류", { fields: [{ label: "학년", type: "dropdown" }] }],
    ["모르는 데이터 형식", { dataType: "list" }],
    ["모르는 교사 권한", { authTeacher: "editAll" }],
    ["모르는 학생 권한", { authStudent: "edit" }],
    ["모르는 학부모 권한", { authParent: "viewAndEdit" }],
    ["모르는 관리자 권한", { authManager: "view" }],
    ["빈 이름", { label: " " }],
    ["경로 구분자가 든 이름", { label: "학적//등록" }],
    ["빈 칸 이름", { fields: [{ label: "", type: "input" }] }],
    ["같은 칸 이름 둘", { fields: [{ label: "학년", type: "input" }, { label: "학년", type: "input" }] }],
    ["글자가 아닌 선택지", { fields: [{ label: "학년", type: "select", options: [1, 2] }] }],
    ["참·거짓이 아닌 합산", { fields: [{ label: "시간", type: "input-number", total: "yes" }] }],
    ["목록이 아닌 칸", { fields: "학년" }],
  ])("틀린 값은 받지 않는다: %s", (_name, extra) => {
    expect(codeOf(() => importFromTransfer("formArchive", recordForm(extra)))).toBe("INVALID_RECORD_FORM");
    expect(codeOf(() => exportForTransfer("formArchive", recordForm(extra), "template"))).toBe("INVALID_RECORD_FORM");
  });

  test("항목이 아닌 값은 받지 않는다", () => {
    for (const value of [null, "학적 등록", [], 3]) expect(codeOf(() => importFromTransfer("formArchive", value))).toBe("INVALID_RECORD_FORM");
  });
});

describe("평가 항목 변환", () => {
  test("권한(auth)은 싣지 않고, 받을 때 authOption에서 다시 만든다", () => {
    const stored = evaluationItem({ auth: { edit: { student: true, teacher: true }, view: { student: true, teacher: true } } });
    const exported = exportForTransfer("formEvaluation", stored, "template");
    expect(exported).toEqual({ label: "평가", type: "select", options: ["A", "B", "C", "D", "E"], combineBy: "term", authOption: "editByTeacherAndStudentCanView" });
    expect(importFromTransfer("formEvaluation", exported).auth).toEqual({ edit: { student: false, teacher: true }, view: { student: true, teacher: true } });
    expect(importFromTransfer("formEvaluation", { ...exported, auth: stored.auth, authOption: "editByStudent" }).auth).toEqual({ edit: { student: true, teacher: false }, view: { student: true, teacher: true } });
    expect(importFromTransfer("formEvaluation", { label: "멘토평가" })).toEqual({
      label: "멘토평가",
      type: "input",
      options: [],
      combineBy: "term",
      authOption: "editByTeacher",
      auth: { edit: { student: false, teacher: true }, view: { student: false, teacher: true } },
    });
  });

  test("종류가 빈 저장 자료는 글 칸으로 내보낸다", () => {
    expect(exportForTransfer("formEvaluation", { label: "세특", type: "", options: [] }, "template")).toEqual({ label: "세특", type: "input", combineBy: "term", authOption: "editByTeacher" });
  });

  test.each([
    ["모르는 종류", { type: "video" }],
    ["모르는 묶는 단위", { combineBy: "month" }],
    ["모르는 권한", { authOption: "editByParent" }],
    ["빈 이름", { label: "" }],
    ["글자가 아닌 선택지", { options: [{ value: "A" }] }],
  ])("틀린 값은 받지 않는다: %s", (_name, extra) => {
    expect(codeOf(() => importFromTransfer("formEvaluation", evaluationItem(extra)))).toBe("INVALID_EVALUATION_ITEM");
    expect(codeOf(() => exportForTransfer("formEvaluation", evaluationItem(extra), "template"))).toBe("INVALID_EVALUATION_ITEM");
  });
});

describe("꾸러미 변환", () => {
  const source = () => ({ title: "[시험] 꾸러미", language: "ko", formArchive: packFile().formArchive, formEvaluation: packFile().formEvaluation, forms: adminForms("samplehs") });

  test("종류 목록에 꾸러미가 있다", () => {
    expect(TEMPLATE_KINDS).toContain("pack");
    expect(PACK_PARTS).toEqual(["formArchive", "formEvaluation", "timetable", "syllabus", "print"]);
  });

  test("기록 양식·평가 항목·관리자 양식을 한 묶음으로 내보내고, 사람·학교 아이디를 싣지 않는다", () => {
    const pack = exportForTransfer("pack", source(), "template");
    expect(pack).toMatchObject({ pack: "[시험] 꾸러미", language: "ko", version: 1 });
    expect(pack.formArchive.map((item) => item.label)).toEqual(["학적 등록", "인적 사항", "창의적 체험활동"]);
    expect(pack.formEvaluation.map((item) => item.label)).toEqual(["자기평가", "멘토평가", "점수", "평가"]);
    expect(pack.forms.map((form) => `${form.type}:${form.title}`)).toEqual(["print:[시험] 생활기록부", "syllabus:[시험] 프로젝트 수업 계획서", "timetable:[시험] 주 4일 시간표"]);
    expect(pack.forms.every((form) => Object.keys(form).sort().join() === "data,title,type")).toBe(true);
    expect(JSON.stringify(pack)).not.toMatch(/samplehs|sample-owner|sample-teacher-09|시험관리자|permissionView/);
    expect(printPathsOf(pack.forms[0]).every((path) => path.startsWith(`${SCHOOL_ID_PLACEHOLDER}//`))).toBe(true);
  });

  test("받으면 출력 양식의 경로가 대상 학교의 아이디로 바뀐다", () => {
    const values = importFromTransfer("pack", exportForTransfer("pack", source(), "template"), { schoolId: "targeths" });
    expect(printPathsOf(values.forms[0])).toEqual(["targeths//archive//창의적 체험활동", "targeths//archive//인적 사항//성명", "targeths//archive//창의적 체험활동//시간[합산]", "targeths//evaluation//연도별/멘토평가"]);
    expect(values.formEvaluation[0].auth.edit.student).toBe(true);
    expect(codeOf(() => importFromTransfer("pack", exportForTransfer("pack", source(), "template")))).toBe("SCHOOL_REQUIRED");
  });

  test("이슈가 준 파일(양식 본문 없음)도 받는다", () => {
    const values = importFromTransfer("pack", packFile());
    expect([values.formArchive.length, values.formEvaluation.length, values.forms.length]).toEqual([3, 4, 0]);
  });

  test("하나라도 틀리면 통째로 받지 않는다", () => {
    const pack = exportForTransfer("pack", source(), "template");
    const broken = (change) => {
      const copy = JSON.parse(JSON.stringify(pack));
      change(copy);
      return codeOf(() => importFromTransfer("pack", copy, { schoolId: "targeths" }));
    };
    expect(broken((copy) => (copy.formArchive[1].fields[0].type = "textarea"))).toBe("INVALID_RECORD_FORM");
    expect(broken((copy) => (copy.formEvaluation[0].authOption = "anyone"))).toBe("INVALID_EVALUATION_ITEM");
    expect(broken((copy) => copy.formArchive.push(copy.formArchive[0]))).toBe("INVALID_PACK");
    expect(broken((copy) => copy.formEvaluation.push(copy.formEvaluation[0]))).toBe("INVALID_PACK");
    expect(broken((copy) => copy.forms.push(copy.forms[0]))).toBe("INVALID_PACK");
    expect(broken((copy) => (copy.forms[0].type = "boardActivity"))).toBe("INVALID_PACK");
    expect(broken((copy) => (copy.forms[0].title = ""))).toBe("INVALID_PACK");
    expect(broken((copy) => (copy.version = 2))).toBe("INVALID_PACK");
    expect(broken((copy) => (copy.formArchive = "학적 등록"))).toBe("INVALID_PACK");
    expect(codeOf(() => importFromTransfer("pack", { pack: "빈 꾸러미", formArchive: [], formEvaluation: [], forms: [] }))).toBe("INVALID_PACK");
    expect(codeOf(() => exportForTransfer("pack", { title: "빈 꾸러미" }, "template"))).toBe("INVALID_PACK");
    expect(codeOf(() => exportForTransfer("pack", source(), "clone"))).toBe("UNKNOWN_PURPOSE");
  });
});

describe("적용 계획(들어갈 것 / 건너뛸 것)", () => {
  const values = importFromTransfer("pack", exportForTransfer("pack", { title: "꾸러미", formArchive: packFile().formArchive, formEvaluation: packFile().formEvaluation, forms: adminForms("samplehs") }, "template"), { schoolId: "targeths" });
  const school = { schoolId: "targeths", schoolName: "받는학교" };
  const plan = (extra = {}) => planPackApply({ values, parts: [...PACK_PARTS], school, season: { formEvaluation: [] }, existingForms: [], usage: {}, ...extra });
  const formOf = (type) => values.forms.find((form) => form.type === type);
  /** 같은 이름에 내용이 다른 양식 */
  const otherForm = (type, title = formOf(type).title) => ({ type, title, data: [{ id: "different" }] });
  const line = (item) => `${item.part}:${item.name}:${item.action}${item.reason ? `:${item.reason}` : ""}`;

  test("빈 학교와 빈 학기에는 전부 들어가고, 순서는 기록 양식 → 평가 항목 → 시간표 → 강의계획서 → 출력 양식이다", () => {
    expect(plan().map(line)).toEqual([
      "formArchive:학적 등록:add",
      "formArchive:인적 사항:add",
      "formArchive:창의적 체험활동:add",
      "formEvaluation:자기평가:add",
      "formEvaluation:멘토평가:add",
      "formEvaluation:점수:add",
      "formEvaluation:평가:add",
      "timetable:[시험] 주 4일 시간표:add",
      "seasonTimetable:[시험] 주 4일 시간표:add",
      "syllabus:[시험] 프로젝트 수업 계획서:add",
      "seasonSyllabus:[시험] 프로젝트 수업 계획서:add",
      "print:[시험] 생활기록부:add",
    ]);
  });

  test("같은 이름의 기록 양식·평가 항목이 있거나 휴지통에 있으면 건너뛴다", () => {
    const items = plan({
      school: { ...school, formArchive: [{ label: "인적 사항" }], deletedFormArchive: [{ label: "학적 등록" }] },
      season: { formEvaluation: [{ label: "점수" }] },
    });
    expect(items.filter((item) => item.action === "skip").map(line)).toEqual([
      `formArchive:학적 등록:skip:${SKIP_REASONS.IN_TRASH}`,
      `formArchive:인적 사항:skip:${SKIP_REASONS.EXISTS}`,
      `formEvaluation:점수:skip:${SKIP_REASONS.EXISTS}`,
    ]);
    expect(items.filter((item) => item.action === "add")).toHaveLength(9);
  });

  test("같은 이름에 내용까지 같은 양식이 있으면 만들지 않고, 그 양식을 학기에 지정한다", () => {
    // 키 순서가 달라도 같은 내용이다.
    const reordered = { data: [...formOf("timetable").data].map((block) => Object.fromEntries(Object.entries(block).reverse())), title: formOf("timetable").title, type: "timetable" };
    const items = plan({ existingForms: [reordered, formOf("print")] });
    expect(items.filter((item) => item.part !== "formArchive" && item.part !== "formEvaluation").map(line)).toEqual([
      `timetable:[시험] 주 4일 시간표:skip:${SKIP_REASONS.EXISTS}`,
      "seasonTimetable:[시험] 주 4일 시간표:add",
      "syllabus:[시험] 프로젝트 수업 계획서:add",
      "seasonSyllabus:[시험] 프로젝트 수업 계획서:add",
      `print:[시험] 생활기록부:skip:${SKIP_REASONS.EXISTS}`,
    ]);
  });

  test("같은 이름에 내용이 다른 양식이 있으면 그 양식은 두고 학교 이름을 붙여 새로 만든다. 그 이름도 있으면 건너뛴다", () => {
    expect(packFormAltTitle("생활기록부", school)).toBe("생활기록부 (받는학교)");
    expect(packFormAltTitle("생활기록부", { schoolId: "targeths" })).toBe("생활기록부 (targeths)");
    const renamed = plan({ existingForms: [otherForm("print"), otherForm("timetable")] }).filter((item) => item.from);
    expect(renamed).toEqual([
      { part: "timetable", name: "[시험] 주 4일 시간표 (받는학교)", action: "add", from: "[시험] 주 4일 시간표" },
      { part: "print", name: "[시험] 생활기록부 (받는학교)", action: "add", from: "[시험] 생활기록부" },
    ]);
    expect(plan({ existingForms: [otherForm("timetable")] }).find((item) => item.part === "seasonTimetable")).toEqual({ part: "seasonTimetable", name: "[시험] 주 4일 시간표 (받는학교)", action: "add" });

    // 붙인 이름에 같은 내용이 있으면(다시 적용) 건너뛰고 그 양식을 지정하고, 다른 내용이 있으면 건너뛰고 지정하지 않는다.
    const alt = packFormAltTitle("[시험] 주 4일 시간표", school);
    const again = plan({ existingForms: [otherForm("timetable"), { ...formOf("timetable"), title: alt }] });
    expect(again.filter((item) => item.part.toLowerCase().includes("timetable")).map(line)).toEqual([`timetable:${alt}:skip:${SKIP_REASONS.EXISTS}`, `seasonTimetable:${alt}:add`]);
    const taken = plan({ existingForms: [otherForm("timetable"), otherForm("timetable", alt)] });
    expect(taken.filter((item) => item.part.toLowerCase().includes("timetable")).map(line)).toEqual([`timetable:${alt}:skip:${SKIP_REASONS.EXISTS}`, `seasonTimetable:${alt}:skip:${SKIP_REASONS.NOT_CREATED}`]);
  });

  test("학기를 고르지 않으면 평가 항목과 학기 지정을 건너뛰고, 양식은 만든다", () => {
    const items = plan({ season: null });
    expect(items.filter((item) => item.reason === SKIP_REASONS.NO_SEASON).map((item) => item.part)).toEqual(["formEvaluation", "formEvaluation", "formEvaluation", "formEvaluation", "seasonTimetable", "seasonSyllabus"]);
    expect(items.filter((item) => item.action === "add").map((item) => item.part)).toEqual(["formArchive", "formArchive", "formArchive", "timetable", "syllabus", "print"]);
  });

  test("값이 든 학기와 이미 지정된 양식은 건드리지 않는다", () => {
    const items = plan({ season: { formEvaluation: [], formTimetable: { title: "쓰던 시간표", data: [{ id: "old" }] } }, usage: { evaluation: true, syllabus: true } });
    expect(items.filter((item) => item.action === "skip").map(line)).toEqual([
      ...["자기평가", "멘토평가", "점수", "평가"].map((name) => `formEvaluation:${name}:skip:${SKIP_REASONS.HAS_DATA}`),
      `seasonTimetable:[시험] 주 4일 시간표:skip:${SKIP_REASONS.ASSIGNED}`,
      `seasonSyllabus:[시험] 프로젝트 수업 계획서:skip:${SKIP_REASONS.HAS_DATA}`,
    ]);
  });

  test("고른 갈래만 계획에 든다", () => {
    expect(partsOf(undefined)).toEqual([...PACK_PARTS]);
    expect(partsOf(["print", "formArchive"])).toEqual(["formArchive", "print"]);
    expect(partsOf(["boardActivity"])).toBeNull();
    expect(partsOf("print")).toBeNull();
    expect(plan({ parts: partsOf(["print"]) }).map(line)).toEqual(["print:[시험] 생활기록부:add"]);
    expect(plan({ parts: [] })).toEqual([]);
  });
});
