import { clockValues, missingSlots, numberValues, slotCombos, slotGroups } from "./slotValues";

test("시각과 숫자 범위", () => {
  expect(clockValues("15:00", "16:20", 20)).toEqual(["15:00", "15:20", "15:40", "16:00"]);
  expect(clockValues("16:00", "15:00", 20)).toEqual([]);
  expect(clockValues("", "15:00", 20)).toEqual([]);
  expect(clockValues("09:00", "10:00", 0)).toEqual([]);
  expect(numberValues(1, 3, 1)).toEqual(["1", "2", "3"]);
  expect(numberValues(0, 1000000, 1)).toHaveLength(500);
});

const fields = [
  { fieldId: "d", values: ["2027-01-11", "2027-01-12"] },
  { fieldId: "t", values: ["15:00", "15:20"] },
];

test("값마다 자리를 만들고, 하나라도 비면 만들지 않는다", () => {
  expect(slotCombos(fields)).toHaveLength(4);
  expect(slotCombos([fields[0], { fieldId: "t", values: [] }])).toEqual([]);
  expect(slotCombos([])).toEqual([]);
});

test("이미 있는 자리는 모자란 만큼만 더한다", () => {
  const existing = [{ values: { d: "2027-01-11", t: "15:00" }, total: 1, availableCount: 0 }];
  expect(missingSlots(fields, 1, existing)).toHaveLength(3);
  expect(missingSlots(fields, 2, existing)).toHaveLength(7);
  expect(missingSlots(fields, 1, slotCombos(fields).map((values) => ({ values, total: 1, availableCount: 1 })))).toEqual([]);
});

test("날짜로 묶고 빈 값이 있는 옛 줄은 뺀다", () => {
  const combos = [
    { values: { d: "2027-01-12", t: "15:00" }, total: 2, availableCount: 1 },
    { values: { d: "2027-01-11", t: "15:00" }, total: 1, availableCount: 1 },
    { values: { d: "2027-01-11" }, total: 1, availableCount: 1 },
  ];
  const groups = slotGroups(["d", "t"], combos, (_id, value) => value);
  expect(groups.map((group) => group.label)).toEqual(["2027-01-11", "2027-01-12"]);
  expect(groups[1].slots).toEqual([{ key: '["2027-01-12","15:00"]', label: "15:00", total: 2, left: 1 }]);
  expect(slotGroups(["t"], [{ values: { t: "15:00" }, availableCount: 1 }], (_id, value) => value)[0]).toMatchObject({ label: "", slots: [{ label: "15:00", total: 1 }] });
});
