/**
 * 보드로 만든 화면을 Alter에 어떻게 부를지 한 곳에서 정한다(#708).
 * 수업 화면의 활동·문서 탭은 속으로 보드를 쓰지만 사용자에겐 「수업」이다. 문맥 줄만 고치고
 * 요약에 「보드 「2학년 과학」」을 남겨 두어, 답에 "「2학년 과학」 보드의 문서 탭"이 나왔다.
 */
export const alterBoardPlace = (boardName: string | undefined, inCourse: boolean) => {
  const name = boardName || (inCourse ? "수업" : "보드");
  return {
    /** 요약 첫머리: 「수업 「2학년 과학」」 또는 「보드 「공지」」 */
    place: `${inCourse ? "수업" : "보드"} 「${name}」`,
    /** 수업 탭일 때만 붙이는 호칭 안내(모델용) */
    note: inCourse
      ? `이 화면은 수업 「${name}」의 탭입니다. 답에서는 「수업」이라 부르고 「보드」라 하지 마세요(도구 이름·결과의 보드는 이 수업의 탭을 뜻합니다).`
      : "",
  };
};
