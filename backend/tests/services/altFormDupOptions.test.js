import { planDupCounterMove } from "../../src/services/altForms.js";
import { freeSeats } from "../../src/services/dupSeats.js";

/** 고를 수 있는 보기만 본다(예전 화면이 쓰는 값) */
const listFreeDupOptions = (params) => {
  const { ready, options } = freeSeats(params);
  return { ready, options };
};

const dup = { enabled: true, mode: "free", allowedCount: 1 };

const room = {
  _id: "room",
  type: "select",
  label: "강의실",
  duplicateCheck: dup,
  options: ["101", "201-1", "201-2", "202-1"],
};

const date = {
  _id: "date",
  type: "date",
  label: "날짜",
  duplicateCheck: dup,
};

const period = {
  _id: "period",
  type: "multiSelect",
  label: "시간표",
  duplicateCheck: dup,
  options: ["11교시", "12교시"],
};

const dupFields = [room, date, period];

const row = (id, data) => ({ _id: id, data });

describe("listFreeDupOptions", () => {
  test("날짜 또는 교시가 비면 목록이 비는다", () => {
    const booked = [
      row("a", {
        room: "101",
        date: "2026-11-18",
        period: ["11교시"],
      }),
    ];

    expect(
      listFreeDupOptions({
        dupFields,
        targetField: room,
        values: { date: "2026-11-18", period: [] },
        rows: booked,
        allowedCount: 1,
      })
    ).toEqual({ ready: false, options: [] });

    expect(
      listFreeDupOptions({
        dupFields,
        targetField: room,
        values: { date: "", period: ["11교시"] },
        rows: booked,
        allowedCount: 1,
      })
    ).toEqual({ ready: false, options: [] });
  });

  test("같은 날짜에 겹치는 교시의 강의실은 빠지고 다른 날짜 예약은 남는다", () => {
    const rows = [
      row("same-day", {
        room: "101",
        date: "2026-11-18",
        period: ["11교시"],
      }),
      row("other-day", {
        room: "201-1",
        date: "2026-11-19",
        period: ["11교시"],
      }),
      row("other-period", {
        room: "201-2",
        date: "2026-11-18",
        period: ["12교시"],
      }),
    ];

    const result = listFreeDupOptions({
      dupFields,
      targetField: room,
      values: { date: "2026-11-18", period: ["11교시"] },
      rows,
      allowedCount: 1,
    });

    expect(result).toEqual({
      ready: true,
      options: ["201-1", "201-2", "202-1"],
    });
  });

  test("고른 교시 중 하나라도 차 있으면 강의실이 빠진다", () => {
    const result = listFreeDupOptions({
      dupFields,
      targetField: room,
      values: { date: "2026-11-18", period: ["11교시", "12교시"] },
      rows: [
        row("p11", {
          room: "101",
          date: "2026-11-18",
          period: ["11교시"],
        }),
        row("p12-other", {
          room: "201-2",
          date: "2026-11-18",
          period: ["12교시"],
        }),
      ],
      allowedCount: 1,
    });

    expect(result.options).toEqual(["201-1", "202-1"]);
  });

  test("옵션 순서는 양식 순서를 유지한다", () => {
    const customRoom = {
      ...room,
      options: ["202-1", "101", "201-1", "201-2"],
    };
    const result = listFreeDupOptions({
      dupFields: [customRoom, date, period],
      targetField: customRoom,
      values: { date: "2026-11-18", period: ["11교시"] },
      rows: [
        row("taken", {
          room: "101",
          date: "2026-11-18",
          period: ["11교시"],
        }),
      ],
      allowedCount: 1,
    });

    expect(result.options).toEqual(["202-1", "201-1", "201-2"]);
  });

  test("수정 중인 자신의 행은 사용 수에서 빠진다", () => {
    const result = listFreeDupOptions({
      dupFields,
      targetField: room,
      values: { date: "2026-11-18", period: ["11교시"] },
      rows: [
        row("mine", {
          room: "101",
          date: "2026-11-18",
          period: ["11교시"],
        }),
      ],
      allowedCount: 1,
      excludeRowId: "mine",
    });

    expect(result.options).toEqual(["101", "201-1", "201-2", "202-1"]);
  });

  test("허용 수량이 2이면 한 건은 남고 두 건이면 빠진다", () => {
    const once = [
      row("a", {
        room: "101",
        date: "2026-11-18",
        period: ["11교시"],
      }),
    ];
    const twice = [
      ...once,
      row("b", {
        room: "101",
        date: "2026-11-18",
        period: ["11교시"],
      }),
    ];
    const values = { date: "2026-11-18", period: ["11교시"] };

    expect(
      listFreeDupOptions({
        dupFields,
        targetField: room,
        values,
        rows: once,
        allowedCount: 2,
      }).options
    ).toContain("101");

    expect(
      listFreeDupOptions({
        dupFields,
        targetField: room,
        values,
        rows: twice,
        allowedCount: 2,
      }).options
    ).not.toContain("101");
  });
});

describe("planDupCounterMove", () => {
  test("같은 조합은 다시 잡지 않고 바뀐 조합만 옮긴다", () => {
    expect(planDupCounterMove(["a", "b"], ["b", "c"])).toEqual({
      claim: ["c"],
      release: ["a"],
    });
    expect(planDupCounterMove(["a", "a"], ["a"])).toEqual({
      claim: [],
      release: ["a"],
    });
    expect(planDupCounterMove(["a"], ["a"])).toEqual({
      claim: [],
      release: [],
    });
  });
});
