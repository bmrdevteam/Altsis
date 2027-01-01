/**
 * 시간표 양식을 교시 목록으로 만든다. 학교급마다 한 시간의 길이와 교시 수가 달라 꾸러미가 저마다 부른다.
 * 요일 머리와 칸 이름은 한국어 요일이다 — 시간표를 읽는 곳(utils/timetableSlots.js)이 「월1」의 첫 글자로 요일을 안다.
 */
import { createBlocks, head } from "./blocks.js";

const WEEKDAYS = Object.freeze(["월", "화", "수", "목", "금"]);
const pad = (value) => String(value).padStart(2, "0");
const clock = (minutes) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const minutesOf = (time) => time.split(":").reduce((hours, minutes) => Number(hours) * 60 + Number(minutes));

/**
 * @param {{ prefix: string, title: string, minutes: number, starts: string[] }} spec minutes: 한 시간의 길이(분), starts: 교시마다의 시작 시각
 * @returns {{ type: "timetable", title: string, data: object[] }}
 */
export const buildTimetable = ({ prefix, title, minutes, starts }) => {
  const { table } = createBlocks(prefix);
  return {
    type: "timetable",
    title,
    data: [
      table({
        columns: [2, ...WEEKDAYS.map(() => 1)],
        rows: [
          [head("교시"), ...WEEKDAYS.map((day) => head(day))],
          ...starts.map((start, index) => {
            const end = clock(minutesOf(start) + minutes);
            const period = index + 1;
            return [
              { type: "timeRange", data: { text: "" }, align: "center", timeRangeStart: start, timeRangeEnd: end, timeRangeDisplayText: `${period}교시 ${start}~${end}` },
              ...WEEKDAYS.map((day) => ({ type: "checkbox", data: { text: "" }, name: `${day}${period}`, align: "center", checked: false })),
            ];
          }),
        ],
      }),
    ],
  };
};
