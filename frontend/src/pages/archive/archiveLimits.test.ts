import { countChanges, maxBytesOf, overLimits } from "./archiveLimits";

const fields = [
  { label: "내용", type: "input", maxBytes: 9 },
  { label: "비고", type: "input" },
  { label: "시간", type: "input-number", maxBytes: 1 },
] as any;

test("최대 바이트는 글 칸에만 있다", () => {
  expect(fields.map(maxBytesOf)).toEqual([9, null, null]);
  expect(maxBytesOf({ type: "input", maxBytes: 0 })).toBeNull();
});

test("고친 글과 더한 줄에서 넘친 칸을 찾고, 고치지 않은 글은 보지 않는다", () => {
  const changes = {
    edited: [
      { rowId: "a", base: { 내용: "예전부터 아주 긴 글" }, values: { 비고: "고침" } },
      { rowId: "b", base: {}, values: { 내용: "가나다라" } },
    ],
    added: [{ rowId: "c", values: { 내용: "가나다", 비고: null } }],
    removed: [{ rowId: "d", base: {} }],
  };
  expect(overLimits(changes, fields)).toEqual([{ field: "내용", bytes: 12, maxBytes: 9 }]);
  expect(countChanges(changes)).toBe(4);
});
