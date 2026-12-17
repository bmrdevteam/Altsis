import { classOccurrences, titleMatches } from "../lib/myClasses.js";
import { seoulDateTime, seoulStamp } from "../lib/wallTime.js";

const science = {
  sourceType: "syllabus",
  id: "s1",
  title: "[측정] 과학 탐구",
  classroom: "과학실",
  time: [
    { label: "월2", day: "월", start: "10:00", end: "10:45" },
    { label: "금1", day: "금", start: "9:05", end: "09:50" },
    { label: "금3", day: "금", start: "11:00", end: "11:45" },
  ],
};
const range = (from, to) => ({ queryStart: seoulDateTime(from, "00:00"), queryEnd: seoulDateTime(to, "23:59") });

describe("수업 시간표에서 기간 회차 펴기 (2026-12-17 하루 정리 측정: 동기화 전 수업이 0개로 보임)", () => {
  test("금요일 하루면 그날 수업 둘을 한국 시간으로", () => {
    const out = classOccurrences({ sources: [science], ...range("2026-12-18", "2026-12-18") });
    expect(out.map((e) => [e.title, seoulStamp(e.start), seoulStamp(e.end), e.sourceType])).toEqual([
      ["[측정] 과학 탐구", "2026-12-18 09:05", "2026-12-18 09:50", "syllabus"],
      ["[측정] 과학 탐구", "2026-12-18 11:00", "2026-12-18 11:45", "syllabus"],
    ]);
    expect(out[0].description).toBe("강의실: 과학실");
  });

  test("한 주면 요일마다, 캘린더에 복사본이 있는 시간은 빼고", () => {
    const out = classOccurrences({
      sources: [science],
      ...range("2026-12-21", "2026-12-27"),
      skip: new Set(["syllabus_s1_2"]),
    });
    expect(out.map((e) => seoulStamp(e.start))).toEqual(["2026-12-21 10:00", "2026-12-25 09:05"]);
  });

  test("학기 등록 기간 밖의 날은 넣지 않음(마지막 날은 넣음)", () => {
    const out = classOccurrences({
      sources: [science],
      period: { start: "2026-09-01T00:00:00.000Z", end: "2026-12-21T00:00:00.000Z" },
      ...range("2026-12-18", "2026-12-28"),
    });
    expect(out.map((e) => seoulStamp(e.start))).toEqual(["2026-12-18 09:05", "2026-12-18 11:00", "2026-12-21 10:00"]);
  });

  test("요일·시각이 없는 블록은 건너뜀, 제목 거르기는 띄어쓰기 무시", () => {
    const broken = { ...science, time: [{ label: "점심" }, { day: "금", start: "", end: "" }] };
    expect(classOccurrences({ sources: [broken], ...range("2026-12-18", "2026-12-18") })).toEqual([]);
    expect(titleMatches("[측정] 과학 탐구", "과학탐구")).toBe(true);
    expect(titleMatches("[측정] 과학 탐구", "국어")).toBe(false);
  });
});
