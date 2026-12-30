/** 평가·기록 칩을 재는 가상 학교 자료: 수업 하나와 담임 기록 양식 하나. 학생 줄은 문제의 화면 문맥이 준다(cases/skillRecords.js). */
export const records = () => ({
  context: {},
  deps: {
    draftSyllabus: async ({ season, user }) => ({ _id: "e".repeat(24), season: season._id, school: season.school, classTitle: "[측정] 2학년 과학", teachers: [{ _id: user._id }] }),
    draftArchiveForms: () => [
      { label: "[측정] 담임 기록", authTeacher: "viewAndEditStudents", authManager: "viewAndEdit", fields: [{ label: "담임 관찰 메모", type: "input" }, { label: "행동특성 및 종합의견", type: "input" }] },
    ],
  },
});
