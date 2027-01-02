import { movingOf } from "./paintShow";

const moving = (style: Partial<Record<"opacity" | "transform" | "clipPath", string>>) =>
  movingOf({ opacity: "1", transform: "none", clipPath: "none", ...style });

test("움직이지 않는 쪽은 그대로 그린다", () => {
  expect(moving({})).toEqual({ alpha: 1, down: 0, hidden: 0 });
  expect(moving({ opacity: "" })).toEqual({ alpha: 1, down: 0, hidden: 0 });
});

test("밝기, 밀기, 닦아내기의 지금 모습을 읽는다", () => {
  expect(moving({ opacity: "0" }).alpha).toBe(0);
  expect(moving({ opacity: "0.4" }).alpha).toBe(0.4);
  expect(moving({ transform: "matrix(1, 0, 0, 1, 0, -120.5)" }).down).toBe(-120.5);
  expect(moving({ clipPath: "inset(0px 0px 0px 25%)" }).hidden).toBe(0.25);
  expect(moving({ clipPath: "inset(0px)" }).hidden).toBe(0);
});
