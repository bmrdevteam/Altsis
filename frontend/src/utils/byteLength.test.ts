import { byteLength } from "./byteLength";

test("한글은 3, 빈칸·괄호는 1바이트로 센다(#2549)", () => {
  expect(byteLength("[클로드 시험] 고친 활동명")).toBe(35);
  expect(byteLength(undefined)).toBe(0);
  expect(byteLength(12)).toBe(2);
});
