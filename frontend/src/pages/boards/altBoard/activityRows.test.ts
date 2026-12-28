/** 활동 템플릿의 「칸 목록」 */
import { activityRows } from "./activityRows";

test("칸을 순서대로, 이름과 종류로 보여 준다. 이름이 없으면 종류를 이름 자리에 쓴다", () => {
  const rows = activityRows({
    fields: [
      { _id: "b", label: "내 생각", type: "textarea", order: 1 },
      { _id: "a", label: "책 제목", type: "text", order: 0 },
      { _id: "c", label: "", type: "date", order: 2 },
    ],
  });
  expect(rows.map((row) => row.key)).toEqual(["a", "b", "c"]);
  expect(rows[0].label).toBe("책 제목");
  expect(rows[0].meta).toBeTruthy();
  expect(rows[2].label).toBeTruthy();
  expect(rows[2].meta).toBeUndefined();
  expect(activityRows(null)).toEqual([]);
});
