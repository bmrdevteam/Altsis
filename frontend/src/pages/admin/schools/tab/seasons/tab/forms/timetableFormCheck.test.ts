import { blockWeekday, parseWeekday } from "utils/weekday";
import { timetableFormGaps } from "./timetableFormCheck";

const text = (value: string) => ({ type: "paragraph", data: { text: value } });
const check = { type: "checkbox" };
const time = { type: "timeRange", timeRangeStart: "09:00", timeRangeEnd: "09:50" };
const form = (table: object[][]) => [{ type: "paragraph" }, { type: "table", data: { table } }];

test("서버와 같은 규칙으로 요일을 읽는다", () => {
  expect(["월", "화요일", "(수)", "Thu", "FRIDAY", "일정", "수업", "1교시", ""].map(parseWeekday)).toEqual([1, 2, 3, 4, 5, null, null, null, null]);
  expect(blockWeekday({ label: "토1" })).toBe(6);
});

test("요일과 시간이 다 있으면 비어 있다", () => {
  expect(timetableFormGaps(form([[text(""), text("월요일"), text("Tue")], [time, check, check]]))).toEqual({ days: [], rows: [] });
});

test("수업이 들어갈 칸이 있는 열과 줄만 알린다", () => {
  const table = [[text("교시"), text("A요일반"), text("월"), text("비고")], [text("1교시"), check, check, text("")], [time, text(""), check, text("")]];
  expect(timetableFormGaps(form(table))).toEqual({ days: ["A요일반"], rows: [2] });
  expect(timetableFormGaps(undefined)).toEqual({ days: [], rows: [] });
});
