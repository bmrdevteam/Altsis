/**
 * 꾸러미 시험 자료(#2791). 지어낸 것만 쓴다.
 * packFile은 이슈 #2791이 출발점으로 준 파일 모양 그대로다(양식 본문 forms만 없다).
 */
export const packFile = () => ({
  pack: "프로젝트 학교 방식 (고등)",
  language: "ko",
  version: 1,
  formArchive: [
    {
      label: "학적 등록",
      dataType: "array",
      fields: [
        { label: "학년", type: "select", options: ["1학년", "2학년", "3학년"] },
        { label: "학번", type: "input" },
        { label: "담임", type: "input" },
      ],
      authStudent: "view",
    },
    {
      label: "인적 사항",
      dataType: "object",
      fields: [
        { label: "성명", type: "input" },
        { label: "성별", type: "select", options: ["남", "여"] },
        { label: "생년월일", type: "input" },
        { label: "주소", type: "input" },
        { label: "사진", type: "file-image" },
        { label: "학적 사항", type: "input" },
        { label: "특기 사항", type: "input" },
        { label: "졸업대장 번호", type: "input" },
      ],
      authStudent: "view",
    },
    {
      label: "창의적 체험활동",
      dataType: "array",
      fields: [
        { label: "학년", type: "select", options: ["1학년", "2학년", "3학년"] },
        { label: "영역", type: "select", options: ["자율활동", "동아리활동", "진로활동"] },
        { label: "시간", type: "input-number", total: true },
        { label: "특기 사항", type: "input" },
      ],
      authStudent: "undefined",
    },
  ],
  formEvaluation: [
    { label: "자기평가", type: "input", combineBy: "term", authOption: "editByStudent" },
    { label: "멘토평가", type: "input", combineBy: "year", authOption: "editByTeacher" },
    { label: "점수", type: "input-number", combineBy: "term", authOption: "editByTeacher" },
    { label: "평가", type: "select", options: ["A", "B", "C", "D", "E"], combineBy: "term", authOption: "editByTeacherAndStudentCanView" },
  ],
});

const dataCell = (location) => ({ id: "c", type: "data", dataText: [{ tag: "DATA", location }] });

/** 저장된 관리자 양식(Form 문서의 모양). 사람 정보가 함께 들어 있다 — 꾸러미에는 실리지 않아야 한다. */
export const adminForms = (schoolId) => {
  const people = { userId: "sample-owner", userName: "시험관리자", permissionView: { teacher: true, exceptions: [{ userId: "sample-teacher-09", userName: "시험교사09", isAllowed: true }] } };
  return [
    {
      ...people,
      type: "print",
      title: "[시험] 생활기록부",
      data: [
        {
          id: "b1",
          type: "table",
          data: {
            columns: [1, 1, 1],
            dataRepeat: { by: `${schoolId}//archive//창의적 체험활동`, index: 0 },
            table: [[dataCell(`${schoolId}//archive//인적 사항//성명`), dataCell(`${schoolId}//archive//창의적 체험활동//시간[합산]`), dataCell(`${schoolId}//evaluation//연도별/멘토평가`)]],
          },
        },
      ],
    },
    { ...people, type: "syllabus", title: "[시험] 프로젝트 수업 계획서", data: [{ id: "s1", type: "table", data: { columns: [1], table: [[{ id: "goal", type: "input", name: "수업 목표" }]] } }] },
    { ...people, type: "timetable", title: "[시험] 주 4일 시간표", data: [{ id: "t1", type: "table", data: { columns: [1, 1], table: [[{ id: "h", type: "paragraph", data: { text: "월" } }, { id: "p1", type: "checkbox", name: "월1" }]] } }] },
  ];
};

/** 출력 양식 표 칸의 자료 연결 경로들. */
export const printPathsOf = (form) => [form.data[0].data.dataRepeat.by, ...form.data[0].data.table[0].map((cell) => cell.dataText[0].location)];
