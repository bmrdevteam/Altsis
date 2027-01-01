import {
  addedRow,
  bestItem,
  cellFor,
  cellsOf,
  GRADE,
  hasRow,
  isSettled,
  matchColumns,
  studentOf,
} from "./recordRows";

const form: any = {
  fields: [
    { _id: "d", label: "일자 또는 기간", type: "date" },
    { _id: "p", label: "장소", type: "text" },
    { _id: "h", label: "시간", type: "text" },
    { _id: "w", label: "학생", type: "userSelect" },
    { _id: "a", label: "결재", type: "approval" },
  ],
};
const volunteer: any = {
  label: "봉사활동실적",
  dataType: "array",
  fields: [
    { label: "학년", type: "select", options: ["1", "2", "3"] },
    { label: "일자 또는 기간", type: "input" },
    { label: "장소 또는 주관기관명", type: "input" },
    { label: "시간", type: "input-number" },
    { label: "확인서", type: "file" },
  ],
};
const reading: any = {
  label: "독서활동상황",
  dataType: "array",
  fields: [{ label: "도서", type: "input" }],
};
const approved = (status: string) => ({
  version: 2,
  overallStatus: status,
  currentStep: 0,
  steps: [{ order: 0, label: "담임", status }],
});
const row = (data = {}, more = {}): any => ({
  _id: "6b36ff1ad7f40e8519f1d81d",
  _respondent: "u1",
  data: {
    d: "2026-12-12",
    p: "지역아동센터",
    h: "3시간",
    a: approved("approved"),
    ...data,
  },
  ...more,
});
const minji: any = {
  _id: "r1",
  user: "u1",
  userId: "s1",
  userName: "김민지",
  grade: "2학년",
};
const doyun: any = {
  _id: "r2",
  user: "u2",
  userId: "s2",
  userName: "이도윤",
  grade: "2",
};

test("모두 승인된 응답만 넣는다. 결재가 없는 활동은 낸 응답이면 된다", () => {
  expect(isSettled(form, row())).toBe(true);
  expect(isSettled(form, row({ a: approved("pending") }))).toBe(false);
  expect(isSettled(form, row({ a: undefined }))).toBe(false);
  expect(
    isSettled({ fields: form.fields.slice(0, 2) }, row({ a: undefined })),
  ).toBe(true);
  expect(isSettled({ fields: [] }, row({}, { isDraft: true }))).toBe(false);
});

test("이름이 같은 문항과 학년을 잇고, 가장 많이 맞는 항목을 먼저 고른다", () => {
  expect(matchColumns(volunteer, form, "학년")).toEqual({
    학년: GRADE,
    "일자 또는 기간": "d",
    "장소 또는 주관기관명": "",
    시간: "h",
  });
  expect(bestItem([reading, volunteer], form, "학년")).toBe(volunteer);
});

test("기억한 짝을 따르고, 일부러 비운 칸은 비운 채 두고, 없어진 문항은 다시 잇는다", () => {
  const columns = matchColumns(volunteer, form, "학년", {
    "장소 또는 주관기관명": "p",
    시간: "",
    "일자 또는 기간": "gone",
  });
  expect(columns).toEqual({
    학년: GRADE,
    "일자 또는 기간": "d",
    "장소 또는 주관기관명": "p",
    시간: "",
  });
});

test("칸의 종류에 맞춰 넣는다", () => {
  const columns = matchColumns(volunteer, form, "학년", {
    "장소 또는 주관기관명": "p",
  });
  const cells = cellsOf(volunteer, columns, form, row(), minji);
  expect(cells).toEqual({
    학년: "2",
    "일자 또는 기간": expect.stringMatching(/^2026\D+12\D+12\D*$/),
    "장소 또는 주관기관명": "지역아동센터",
    시간: "3",
  });
  expect(cellFor(volunteer.fields[0], "5")).toBe("");
  expect(
    addedRow(volunteer, row()._id, { ...cells, "장소 또는 주관기관명": " " }),
  ).toEqual({
    rowId: row()._id,
    values: { 학년: "2", "일자 또는 기간": cells["일자 또는 기간"], 시간: 3 },
  });
});

test("낸 학생의 기록에 넣고, 교사가 낸 것은 고른 학생 한 명에게 넣는다", () => {
  const students = [minji, doyun];
  expect(studentOf(form, row({ w: { user: "u2" } }), students)).toBe(minji);
  const byTeacher = { _respondent: "t1" };
  expect(studentOf(form, row({ w: { user: "u2" } }, byTeacher), students)).toBe(
    doyun,
  );
  expect(
    studentOf(form, row({ w: [{ userId: "s1" }] }, byTeacher), students),
  ).toBe(minji);
  expect(
    studentOf(
      form,
      row({ w: [{ user: "u1" }, { user: "u2" }] }, byTeacher),
      students,
    ),
  ).toBeUndefined();
  expect(studentOf(form, row({}, byTeacher), students)).toBeUndefined();
});

test("응답 번호로 이미 넣은 줄을 안다", () => {
  expect(hasRow([{ _rowId: row()._id }], row()._id)).toBe(true);
  expect(hasRow(undefined, row()._id)).toBe(false);
});
