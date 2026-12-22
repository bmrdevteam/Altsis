/**
 * 줄 단추(onClick)에 넘길 줄(#2384, #2370).
 *
 * 표는 그리려고 줄을 펼친다: `parents: [{…}]`는 `parents.0.user`로, `issue: {…}`는 `issue.view`로 풀린다.
 * 그 펼친 줄을 그대로 단추에 넘기면 받는 쪽은 `row.parents`·`row.issue`가 없다고 읽어 빈 값으로 팝업을 열고,
 * 그대로 저장하면 저장된 값이 지워진다(같은 원인의 사고가 발급 설정·열람 권한·학부모 연결에서 났다).
 *
 * 그래서 단추에는 안쪽 객체·배열을 되살린 줄을 넘긴다. 펼친 열쇠도 그대로 둬서,
 * `row["a.b"]`로 읽던 기존 코드는 그대로 돈다. 표에서 고친 칸의 값도 반영된다(펼친 줄에서 되살리므로).
 */
import { unflattenObject } from "functions/functions";

export const rowForHandler = <T extends Record<string, any>>(row: T): T & Record<string, any> => ({
  ...unflattenObject(row),
  ...row,
});
