/** 고르기 전에 보여 줄 남은 자리(선착순·자리 예약). 저장된 옛 설정 그대로 센다. */
import { freeSeats, isSeatFieldType } from "../../src/services/dupSeats.js";

const dup = (allowedCount = 1) => ({ enabled: true, mode: "free", allowedCount });
const club = { _id: "club", type: "radio", options: ["천문", "도예", "천문", ""], duplicateCheck: dup(3) };
const date = { _id: "date", type: "multiDate", duplicateCheck: dup() };
const period = { _id: "period", type: "multiSelect", options: ["1교시", "2교시"], duplicateCheck: dup() };
const room = { _id: "room", type: "select", options: ["201", "101"], duplicateCheck: dup() };
const row = (id, data) => ({ _id: id, data });

test("선착순: 보기마다 남은 수를 주고, 넘쳐도 0에서 멈춘다", () => {
  const rows = [row("a", { club: "천문" }), row("b", { club: "천문" }), ...[1, 2, 3, 4].map((n) => row(`c${n}`, { club: "도예" }))];
  expect(freeSeats({ dupFields: [club], targetField: club, values: {}, rows, allowedCount: 3 })).toEqual({
    ready: true,
    left: { 천문: 1, 도예: 0 },
    options: ["천문"],
  });
});

test("자리 예약: 고른 날짜와 교시에서 가장 적게 남은 것을 따른다", () => {
  const dupFields = [date, period, room];
  const rows = [row("a", { date: ["2027-01-12"], period: ["2교시"], room: "101" })];
  const ask = (values) => freeSeats({ dupFields, targetField: room, values, rows, allowedCount: 1 });
  expect(ask({ date: ["2027-01-11"], period: ["1교시", "2교시"] }).left).toEqual({ 101: 1, 201: 1 });
  expect(ask({ date: ["2027-01-11", "2027-01-12"], period: ["1교시", "2교시"] }).left).toEqual({ 101: 0, 201: 1 });
  expect(ask({ date: ["2027-01-11"], period: [] })).toEqual({ ready: false, left: {}, options: [] });
});

test("다중 선택은 보기마다 따로 센다", () => {
  const rows = [row("a", { date: ["2027-01-12"], period: ["2교시"], room: "101" })];
  const values = { date: ["2027-01-12"], period: ["2교시"], room: "101" };
  const ask = (excludeRowId) => freeSeats({ dupFields: [date, period, room], targetField: period, values, rows, allowedCount: 1, excludeRowId });
  expect(ask().left).toEqual({ "1교시": 1, "2교시": 0 });
  expect(ask("a").left).toEqual({ "1교시": 1, "2교시": 1 });
});

test("날짜 문항은 고른 날짜만 세고, 날짜가 아닌 값은 버린다", () => {
  const rows = [row("a", { date: ["2027-01-11", "2027-01-12"] }), row("b", { date: ["2027-01-11"] })];
  const values = { date: ["2027-01-11", "2027-01-12", "x", { $gt: "" }] };
  expect(freeSeats({ dupFields: [date], targetField: date, values, rows, allowedCount: 2 }).left).toEqual({ "2027-01-11": 0, "2027-01-12": 1 });
});

test("숫자로 된 보기도 양식 순서를 지킨다", () => {
  expect(freeSeats({ dupFields: [room], targetField: room, values: {}, rows: [], allowedCount: 1 }).options).toEqual(["201", "101"]);
});

test("묶이지 않은 문항은 세지 않는다", () => {
  expect(freeSeats({ dupFields: [club], targetField: room, values: {}, rows: [], allowedCount: 1 })).toEqual({ ready: false, left: {}, options: [] });
  expect(["select", "radio", "multiSelect", "date", "multiDate"].every(isSeatFieldType)).toBe(true);
  expect(isSeatFieldType("text")).toBe(false);
});
