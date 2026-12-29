/** 학생 선택 창의 검색: 이름, ID, 학년, 그룹, 담임 */
export default function matchesStudentKeyword(reg: any, q: string): boolean {
  if (!q) return true;
  const haystack = [
    reg.userName,
    reg.userId,
    reg.grade,
    reg.group,
    reg.teacherName,
    reg.subTeacherName,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}
