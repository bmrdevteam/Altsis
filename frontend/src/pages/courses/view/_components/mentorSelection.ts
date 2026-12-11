/**
 * 교사 선택 팝업의 선택 결과를 수업의 교사 목록으로 바꾼다.
 *
 * 이미 수업에 있던 교사는 원래 항목을 그대로 돌려준다. 그래야 승인(confirmed)·
 * 캘린더 숨김처럼 이 팝업이 다루지 않는 값이 화면과 저장 요청에서 빠지지 않는다.
 * 새로 고른 교사는 누구인지(_id, userId, userName)만 담는다. 승인 여부는 서버가
 * 정한다(새 교사는 승인 전으로 시작).
 */

export type TeacherIdentity = {
  _id: string;
  userId: string;
  userName: string;
};

export function buildSelectedTeachers<T extends TeacherIdentity>(
  previous: readonly T[] | undefined,
  picked: readonly TeacherIdentity[]
): (T | TeacherIdentity)[] {
  const previousById = new Map(
    (previous ?? []).map((teacher) => [String(teacher._id), teacher])
  );
  const seen = new Set<string>();
  const result: (T | TeacherIdentity)[] = [];
  for (const teacher of picked) {
    const key = String(teacher._id);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(
      previousById.get(key) ?? {
        _id: teacher._id,
        userId: teacher.userId,
        userName: teacher.userName,
      }
    );
  }
  return result;
}
