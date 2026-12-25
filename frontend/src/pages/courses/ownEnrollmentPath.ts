/**
 * 수업 화면(`/courses/mentoring/<수업>`)을 연 사람이 그 수업의 수강생이면 갈 수강 화면 주소. 수강생이 아니면 null.
 * 전체 목록·검색·일정·받은 링크가 저마다 고르지 않고 도착한 화면이 한 번 정한다(#2734). 보던 탭(해시)은 이어 준다.
 */
export const ownEnrollmentPath = (
  enrollments: readonly { _id: string; student?: string }[],
  userId: string | undefined,
  hash = ""
): string | null => {
  const own = userId ? enrollments.find((e) => String(e.student ?? "") === String(userId)) : undefined;
  return own ? `/courses/enrolled/${own._id}${hash}` : null;
};
