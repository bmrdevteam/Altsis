/**
 * 템플릿 변환기(#2778): 쓰임마다 무엇을 빼고 무엇을 바꿔 쓰는지. DB 없이 본다.
 * 내려받기·올리기 왕복은 altFormRoundTripDb.test.js, 저장소와 권한은 templateStoreDb.test.js가 본다.
 */
import { exportForTransfer, importFromTransfer } from "../../src/services/templateConverter/index.js";
import { SCHOOL_ID_PLACEHOLDER, rewriteDataPath } from "../../src/services/templateConverter/adminForm.js";
import { TEMPLATE_KINDS } from "../../src/constants/templates.js";
import { conditionalFields, discussionForm, reservationForm } from "../fixtures/templateRoundTripForms.js";

const ACADEMY = "sample-academy";
/** 저장된 활동처럼 칸 id와 목록 안 번호를 붙인다. */
const stored = (file, extra = {}) => ({
  _id: "form-1",
  kind: "form",
  isDraft: false,
  ...file,
  fields: file.fields.map((field, index) => ({ _id: field._id || `field-${index}`, ...field, attachments: field.attachments?.map((one, n) => ({ _id: `att-${n}`, ...one })) })),
  ...extra,
});
const pathsOf = (value, path = "") =>
  Array.isArray(value)
    ? value.flatMap((item) => pathsOf(item, `${path}[]`))
    : value && typeof value === "object"
      ? Object.entries(value).flatMap(([key, inner]) => pathsOf(inner, path ? `${path}.${key}` : key))
      : [path];

describe("보드 활동: 템플릿으로 내보내기", () => {
  const template = exportForTransfer("boardActivity", stored(reservationForm(ACADEMY), { isDraft: true, members: { groups: { teacher: true }, users: [{ user: "u1", userId: "sample-student-01", userName: "시험학생01" }] } }), "template");
  const text = JSON.stringify(template);

  test("결재자·회람 대상·결재 그룹 구성원·멤버의 사람 정보를 뺀다", () => {
    for (const personal of ["sample-teacher-0", "시험교사0", "sample-student-01", "시험학생01", "00000000000000000000000"]) expect(text).not.toContain(personal);
    expect(template.approvalGroups.map((group) => group.members)).toEqual([[], []]);
  });

  test("결재 단계의 이름과 방식은 남긴다", () => {
    expect(template.fields.find((field) => field.type === "approval").approvalLine.steps).toEqual([
      { order: 0, label: "담당", mode: "pick" },
      { order: 1, label: "부장", mode: "fixed" },
    ]);
    expect(template.fields.find((field) => field.type === "circulation").circulation).toEqual({ mode: "fixed", users: [] });
    expect(template.approvalGroups.map(({ id, title, kind }) => ({ id, title, kind }))).toEqual([
      { id: "group-facility", title: "시설 담당", kind: "approver" },
      { id: "group-notice", title: "알림 받는 사람", kind: "circulation" },
    ]);
  });

  test("첨부 파일 키를 뺀다(링크는 남긴다)", () => {
    expect(text).not.toContain(`${ACADEMY}/forms/`);
    expect(template.fields.some((field) => "attachments" in field)).toBe(false);
    expect(template.fields[0].links[0].url).toBe("https://example.com/rooms/rules");
  });

  test("열림·마감 날짜와 날짜 범위를 빼고, 나머지 규칙은 남긴다", () => {
    expect(template.settings).not.toHaveProperty("openAt");
    expect(template.settings).not.toHaveProperty("closeAt");
    expect(template.fields.find((field) => field.label === "사용 날짜").validation).toEqual({ allowedDays: [1, 2, 3, 4, 5], availableFrom: "09:00", availableFromDays: 7, availableUntil: "16:00", availableUntilDays: 1 });
    expect(text).not.toContain("2031-");
    expect(template.settings).toMatchObject({ allowResubmit: true, allowMultipleResponses: true, showOwnerFields: true });
  });

  test("요일마다 설정은 요일·시각만 남는다", () => {
    const weekly = exportForTransfer("boardActivity", stored(discussionForm()), "template");
    expect(weekly.settings.weekdaySchedule).toEqual({ enabled: true, daysOfWeek: [1, 4], startTime: "09:00", endTime: "17:00", endDayOffset: 1 });
    expect(JSON.stringify(weekly)).not.toContain("2031-");
  });

  test("비공개 여부·작성 권한과 응답은 싣지 않고, 멤버 제한은 역할 묶음만 남는다", () => {
    expect(Object.keys(template).sort()).toEqual(["approvalGroups", "description", "fields", "kind", "members", "rubrics", "settings", "title"]);
    expect(template.members.users).toEqual([]);
  });

  test("목록 안 번호(_id)는 칸 id만 남는다", () => {
    expect([...new Set(pathsOf(template).filter((path) => /(^|\.)_id$/.test(path)))]).toEqual(["fields[]._id"]);
  });
});

describe("보드 활동: 받기", () => {
  test("칸마다 새 id를 붙이고 조건부 표시가 새 id를 가리킨다", () => {
    const portable = exportForTransfer("boardActivity", stored({ title: "조건", fields: conditionalFields() }), "template");
    const values = importFromTransfer("boardActivity", portable, { academyId: ACADEMY });
    expect(values.fields.map((field) => field._id)).not.toContain("field-kind");
    expect(values.fields[1].displayCondition.conditions[0].fieldId).toBe(values.fields[0]._id);
  });

  test("복제는 사람 정보·첨부·날짜·멤버를 그대로 옮긴다(같은 학원 안)", () => {
    const original = stored(reservationForm("other-academy"), { isDraft: true, members: { groups: {}, users: [{ user: "u1", userId: "sample-student-01", userName: "시험학생01" }] } });
    const values = importFromTransfer("boardActivity", exportForTransfer("boardActivity", original, "clone"), { academyId: ACADEMY, trusted: true });
    expect(values.fields.find((field) => field.type === "approval").approvalLine.steps[1].approver).toMatchObject({ userId: "sample-teacher-01" });
    expect(values.fields[0].attachments[0].key).toBe("other-academy/forms/sample-room-rules.pdf");
    expect(values.settings.openAt).toBe("2031-03-02T00:00:00.000Z");
    expect(values.members.users).toEqual([{ user: "u1", userId: "sample-student-01", userName: "시험학생01" }]);
    expect(values.isDraft).toBe(true);
  });

  test("파일에 적힌 멤버의 사람은 받지 않는다", () => {
    const values = importFromTransfer("boardActivity", { title: "t", fields: [], members: { groups: { teacher: true }, users: [{ userId: "someone" }] } }, { academyId: ACADEMY });
    expect(values.members).toEqual({ groups: { manager: false, teacher: true, student: false, parent: false }, users: [] });
  });

  test("모르는 종류와 쓰임은 거절한다", () => {
    expect(() => exportForTransfer("recordForm", {}, "template")).toThrow("UNSUPPORTED_KIND");
    expect(() => exportForTransfer("boardActivity", stored({ title: "t", fields: [] }), "gallery")).toThrow("UNKNOWN_PURPOSE");
    expect(() => importFromTransfer("print", { type: "syllabus", data: [] })).toThrow("UNSUPPORTED_KIND");
    expect(TEMPLATE_KINDS).toEqual(["boardActivity", "timetable", "syllabus", "print", "pack", "boardPost", "board"]);
  });
});

describe("관리자 양식", () => {
  const cell = (...dataText) => ({ id: "c", type: "data", dataText });
  const data = (location) => ({ tag: "DATA", location });
  const printForm = () => ({
    _id: "form-1",
    type: "print",
    title: "[시험] 생활기록부",
    userId: "sample-owner",
    userName: "시험관리자",
    archived: true,
    permissionView: { teacher: true, student: false, parent: false, exceptions: [{ user: "u9", userId: "sample-teacher-09", userName: "시험교사09", isAllowed: true }] },
    issue: { view: "both", request: true, approvalLine: { steps: [{ order: 0, label: "담임", mode: "fixed", approver: { user: "u8", userId: "sample-teacher-08", userName: "시험교사08" } }] } },
    data: [
      { id: "b1", type: "paragraph", data: { text: "성적 / 출결 안내" }, "__reactFiber$abc": { stateNode: {} } },
      {
        id: "b2",
        type: "table",
        data: {
          columns: [1, 1],
          dataRepeat: { by: "samplehs//archive//수상", index: 1, max: 5 },
          dataFilter: [{ key: "k", by: "1학기/성취도", operator: "===", value: "A" }],
          table: [
            [cell(data("samplehs//archive//인적사항//이름"), { "__reactFiber$abc": { a: 1 }, "__reactProps$abc": {} }, "님"), cell(data("samplehs//evaluation//1학기/성취도"))],
            [cell(data("samplehs/evaluation/1학기/점수")), cell(data("samplehs/archive/수상/수상명[합산]"), { tag: "BR" })],
          ],
        },
      },
      { id: "b3", type: "chart", data: { source: "samplehs//evaluation", categoryField: "교과", series: [{ field: "1학기/점수" }] } },
    ],
  });

  const template = exportForTransfer("print", printForm(), "template");
  const text = JSON.stringify(template);
  const table = template.data[1].data.table;

  test("종류·이름·본문만 싣는다(작성자, 열람 예외의 사람, 결재자, 보관 상태를 뺀다)", () => {
    expect(Object.keys(template).sort()).toEqual(["data", "title", "type"]);
    for (const personal of ["sample-owner", "시험관리자", "sample-teacher-0", "시험교사0"]) expect(text).not.toContain(personal);
  });

  test("학교 아이디 경로를 자리표시로 바꾸고, 받을 때 대상 학교의 것으로 바꿔 쓴다", () => {
    expect(text).not.toContain("samplehs");
    expect(table[0][0].dataText[0].location).toBe(`${SCHOOL_ID_PLACEHOLDER}//archive//인적사항//이름`);
    expect(template.data[1].data.dataRepeat).toEqual({ by: `${SCHOOL_ID_PLACEHOLDER}//archive//수상`, index: 1, max: 5 });
    expect(template.data[2].data.source).toBe(`${SCHOOL_ID_PLACEHOLDER}//evaluation`);

    const applied = importFromTransfer("print", template, { schoolId: "otherhs" });
    expect(JSON.stringify(applied)).not.toContain(SCHOOL_ID_PLACEHOLDER);
    expect(applied.data[1].data.table[0][0].dataText[0].location).toBe("otherhs//archive//인적사항//이름");
    expect(applied.data[1].data.table[0][1].dataText[0].location).toBe("otherhs//evaluation//1학기/성취도");
    expect(applied.data[1].data.dataRepeat.by).toBe("otherhs//archive//수상");
    expect(applied.data[2].data.source).toBe("otherhs//evaluation");
  });

  test("대상 학교 없이는 자리표시가 든 템플릿을 받지 않는다", () => {
    expect(() => importFromTransfer("print", template)).toThrow("SCHOOL_REQUIRED");
  });

  test("`/` 하나짜리 옛 표기를 지금 표기로 바꾼다(항목 이름 안의 `/`는 그대로)", () => {
    expect(table[1][0].dataText[0].location).toBe(`${SCHOOL_ID_PLACEHOLDER}//evaluation//1학기/점수`);
    expect(table[1][1].dataText[0].location).toBe(`${SCHOOL_ID_PLACEHOLDER}//archive//수상//수상명[합산]`);
    expect(rewriteDataPath("samplehs/evaluation/연도별/세특")).toBe("samplehs//evaluation//연도별/세특");
    expect(rewriteDataPath("samplehs/evaluation")).toBe("samplehs//evaluation");
    expect(rewriteDataPath("samplehs//evaluation//1학기/성취도")).toBe("samplehs//evaluation//1학기/성취도");
    // 경로가 아닌 글자와 이름만 가리키는 조건은 손대지 않는다.
    expect(rewriteDataPath("성적 / 출결 안내", "otherhs")).toBe("성적 / 출결 안내");
    expect(rewriteDataPath("1학기/성취도", "otherhs")).toBe("1학기/성취도");
    expect(template.data[0].data.text).toBe("성적 / 출결 안내");
    expect(template.data[1].data.dataFilter).toEqual([{ key: "k", by: "1학기/성취도", operator: "===", value: "A" }]);
    expect(template.data[2].data.series).toEqual([{ field: "1학기/점수" }]);
  });

  test("화면 내부 정보 키를 지운다", () => {
    expect(text).not.toContain("__react");
    expect(Object.keys(template.data[0]).sort()).toEqual(["data", "id", "type"]);
    expect(table[0][0].dataText).toEqual([{ tag: "DATA", location: `${SCHOOL_ID_PLACEHOLDER}//archive//인적사항//이름` }, "님"]);
    expect(table[1][1].dataText[1]).toEqual({ tag: "BR" });
  });

  test("복제는 학교 아이디를 그대로 두고 옛 표기와 내부 키만 정리한다", () => {
    const values = importFromTransfer("print", exportForTransfer("print", printForm(), "clone"));
    expect(JSON.stringify(values)).not.toContain("__react");
    expect(values.data[1].data.table[1][0].dataText[0].location).toBe("samplehs//evaluation//1학기/점수");
    expect(values.data[1].data.dataRepeat.by).toBe("samplehs//archive//수상");
  });

  test("시간표·강의계획서 양식은 칸 id와 이름을 그대로 옮긴다", () => {
    const syllabus = { type: "syllabus", title: "[시험] 강의계획서", data: [{ id: "form-1-b1", type: "table", data: { columns: [1], table: [[{ id: "cell-goal", type: "input", name: "수업 목표", options: [{ value: "1학년" }] }]] } }] };
    const values = importFromTransfer("syllabus", exportForTransfer("syllabus", syllabus, "template"));
    expect(values).toEqual(syllabus);
    expect(() => exportForTransfer("timetable", syllabus, "template")).toThrow("UNSUPPORTED_KIND");
  });
});
