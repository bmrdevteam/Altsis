import { isMaxBytes, maxBytesOf, overLimitCell, utf8Bytes } from "../../src/services/archiveFieldLimit.js";

const item = { dataType: "array", fields: [{ label: "활동명", maxBytes: 9 }, { label: "시간", type: "input-number", maxBytes: 1 }, { label: "비고" }] };

test("한글은 3, 영문·숫자·줄바꿈은 1바이트로 센다", () => {
  expect(utf8Bytes("가a1\n")).toBe(6);
  expect(utf8Bytes(null)).toBe(0);
});

test("글 칸에 정한 1 이상의 정수만 한도다", () => {
  expect(item.fields.map(maxBytesOf)).toEqual([9, null, null]);
  expect([undefined, null, 1, 1500].every(isMaxBytes)).toBe(true);
  expect([0, -1, 1.5, "150", NaN].some(isMaxBytes)).toBe(false);
});

test("고친 칸과 더한 줄이 한도를 넘으면 그 칸을 알린다", () => {
  const over = { field: "활동명", maxBytes: 9, bytes: 12 };
  expect(overLimitCell(item, [], { changes: { edited: [{ values: { 활동명: "네글자다" } }] } })).toEqual(over);
  expect(overLimitCell(item, [], { changes: { added: [{ values: { 활동명: "네글자다" } }] } })).toEqual(over);
  expect(overLimitCell(item, [], { changes: { edited: [{ values: { 활동명: "세글자" } }] } })).toBeNull();
  expect(overLimitCell(item, [], { changes: { removed: [{ base: { 활동명: "네글자다" } }] } })).toBeNull();
});

test("항목 전체를 보내는 옛 탭에서는 이미 저장돼 있던 긴 글을 막지 않는다", () => {
  const stored = [{ 활동명: "네글자다" }];
  expect(overLimitCell(item, stored, { data: [{ 활동명: "네글자다" }, { 활동명: "새글" }] })).toBeNull();
  expect(overLimitCell(item, stored, { data: [{ 활동명: "다른네자" }] })).toMatchObject({ field: "활동명" });
});
