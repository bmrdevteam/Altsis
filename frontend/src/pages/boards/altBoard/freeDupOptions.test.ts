import { TAltFormField } from "types/altForm";
import {
  freeDupChoiceHint,
  freeDupShownOptions,
  shouldClearFreeDupValue,
  TFreeDupListState,
} from "./freeDupOptions";

const dup = {
  enabled: true,
  mode: "free" as const,
  allowedCount: 1,
};

const field = (partial: Partial<TAltFormField>): TAltFormField =>
  partial as TAltFormField;

const room = field({
  _id: "room",
  type: "select",
  label: "강의실",
  duplicateCheck: dup,
  options: ["101", "201-1"],
});
const date = field({
  _id: "date",
  type: "date",
  label: "날짜",
  duplicateCheck: dup,
});
const period = field({
  _id: "period",
  type: "multiSelect",
  label: "시간표",
  duplicateCheck: dup,
  options: ["11교시", "12교시"],
});
const dupFields = [room, date, period];

const ready: TFreeDupListState = {
  ready: true,
  options: ["201-1"],
  failed: false,
  settled: true,
};

describe("freeDupShownOptions", () => {
  test("날짜나 교시가 비어 있으면 강의실 목록이 비어 있다", () => {
    expect(
      freeDupShownOptions(
        room,
        dupFields,
        { date: "2026-11-18", period: [] },
        ready
      )
    ).toEqual([]);
    expect(
      freeDupShownOptions(
        room,
        dupFields,
        { date: "", period: ["11교시"] },
        ready
      )
    ).toEqual([]);
  });

  test("날짜와 교시가 있으면 서버가 돌려준 강의실만 보여 준다", () => {
    expect(
      freeDupShownOptions(
        room,
        dupFields,
        { date: "2026-11-18", period: ["11교시"] },
        ready
      )
    ).toEqual(["201-1"]);
  });
});

describe("shouldClearFreeDupValue", () => {
  test("날짜가 비면 이미 고른 강의실을 지운다", () => {
    expect(
      shouldClearFreeDupValue(
        room,
        dupFields,
        { room: "101", date: "", period: ["11교시"] },
        ready
      )
    ).toBe(true);
  });

  test("조회가 끝나기 전에는 고른 값을 지우지 않는다", () => {
    expect(
      shouldClearFreeDupValue(
        room,
        dupFields,
        { room: "101", date: "2026-11-18", period: ["11교시"] },
        { ready: false, options: [], failed: false, settled: false }
      )
    ).toBe(false);
  });

  test("목록에 없는 강의실은 지운다", () => {
    expect(
      shouldClearFreeDupValue(
        room,
        dupFields,
        { room: "101", date: "2026-11-18", period: ["11교시"] },
        ready
      )
    ).toBe(true);
  });
});

describe("freeDupChoiceHint", () => {
  test("비어 있는 날짜·시간표 이름을 안내한다", () => {
    expect(
      freeDupChoiceHint(
        room,
        dupFields,
        { date: "", period: [] },
        undefined
      )
    ).toBe("날짜, 시간표 항목을 먼저 선택하면 가능한 항목만 표시됩니다.");
  });

  test("남은 강의실이 없으면 그 시간에는 없다고 안내한다", () => {
    expect(
      freeDupChoiceHint(
        room,
        dupFields,
        { date: "2026-11-18", period: ["11교시"] },
        { ready: true, options: [], failed: false, settled: true }
      )
    ).toBe("이 시간에는 선택할 수 있는 항목이 없습니다.");
  });
});
