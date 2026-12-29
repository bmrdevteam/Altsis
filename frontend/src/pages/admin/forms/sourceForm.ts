/**
 * 표의 줄에서 원래 양식을 찾는다(#2370).
 *
 * 표(tableV2)는 줄을 그리려고 양식을 펼친다: `issue: {…}`, `permissionView: {…}` 같은 안쪽 객체가
 * `issue.view`, `permissionView.teacher` 같은 열쇠로 풀린다. 줄 단추가 넘겨 주는 것은 이 펼친 줄이라,
 * 그대로 팝업에 주면 팝업은 설정이 없는 양식으로 읽고 기본값을 보여 준다(그대로 저장하면 설정이 지워진다).
 * 설정을 여는 팝업에는 반드시 원래 양식을 넘긴다.
 */
export const sourceFormOf = <T extends { _id?: string }>(
  forms: T[],
  row: { _id?: string } | null | undefined,
): T | undefined =>
  row?._id ? forms.find((form) => form._id === row._id) : undefined;
