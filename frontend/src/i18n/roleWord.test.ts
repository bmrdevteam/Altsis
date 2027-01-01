/** 영어에서 「등급」(계정)과 「학년」이 같은 말이면 사용자 표에서 둘을 가를 수 없다. */
import i18n from "i18n";

const en = i18n.getFixedT("en");

test("계정 등급은 Role, 학년은 Grade", () => {
  for (const key of ["admin:c.grade", "owner:col.auth"] as const) expect(en(key)).toBe("Role");
  for (const key of ["courses:c.grade", "owner:col.grade"] as const) expect(en(key)).toBe("Grade");
});

test("대시보드 수 카드의 이름은 모두 복수", () => {
  const cards = ["students", "teachers", "courses", "enrollments"] as const;
  for (const key of cards) expect(en(`admin:dashboard.${key}`)).toMatch(/s$/);
});
