import { PERIODS } from "./dayWorld.js";
import { ROOMS, SUBJECTS, WEEKDAYS } from "./daySeedPlan.js";

const textCell = (text) => ({ type: "paragraph", data: { text } });
/** 수업을 개설하려면 학기에 있어야 하는 목록: 교과목, 강의실, 시간표 양식(월~금, 1~7교시). 없으면 Alter도 화면도 수업을 열 수 없다. */
export const SEASON_COURSE_LISTS = {
  subjects: { label: ["교과"], data: [...new Map(Object.values(SUBJECTS).map((row) => [row.join("/"), row])).values()] },
  classrooms: [...new Set(Object.values(ROOMS))],
  formTimetable: {
    title: "시험용 시간표",
    data: [
      {
        type: "table",
        data: {
          table: [
            [textCell(""), ...WEEKDAYS.slice(0, 5).map(textCell)],
            ...Object.entries(PERIODS).map(([period, [start, end]]) => [
              { ...textCell(`${period}교시`), timeRangeStart: start, timeRangeEnd: end },
              ...WEEKDAYS.slice(0, 5).map((day) => ({ type: "checkbox", id: `${day}${period}`, name: `${day}${period}` })),
            ]),
          ],
        },
      },
    ],
  },
};
