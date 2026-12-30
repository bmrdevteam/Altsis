import { applyCourseBasics } from "./courseBasicsDraft";

describe("#907 초안의 수업 개설 칸 넣기", () => {
  const setters = () => ({
    subjects: [["융합", "프로젝트"], ["과학"]],
    setTitle: jest.fn(),
    setSubject: jest.fn(),
    setLimit: jest.fn(),
  });

  test("수업명·교과·수강정원을 화면 입력에 넣는다", () => {
    const s = setters();
    const out = applyCourseBasics({ 수업명: "[그록 시험] AI 탐구", 교과: "융합 > 프로젝트", 수강정원: "20" }, s);
    expect(out).toEqual({ applied: 3, skipped: 0 });
    expect(s.setTitle).toHaveBeenCalledWith("[그록 시험] AI 탐구");
    expect(s.setSubject).toHaveBeenCalledWith(["융합", "프로젝트"]);
    expect(s.setLimit).toHaveBeenCalledWith("20");
  });

  test("이번 학기 교과 목록에 없는 교과와 숫자가 아닌 정원은 넣지 않는다", () => {
    const s = setters();
    const out = applyCourseBasics({ 교과: "국어", 수강정원: "스무 명" }, s);
    expect(out).toEqual({ applied: 0, skipped: 2 });
    expect(s.setSubject).not.toHaveBeenCalled();
    expect(s.setLimit).not.toHaveBeenCalled();
  });
});

test("새 수업 초안의 시간은 시간표 칸으로, 강의실은 이름으로 넣는다", () => {
  const setTime = jest.fn();
  const setClassroom = jest.fn();
  const time = [{ label: "월4", day: "월", start: "12:00", end: "12:50" }];
  const base = { setTitle: jest.fn(), setSubject: jest.fn(), setLimit: jest.fn() };
  expect(applyCourseBasics({ 시간: "월 4교시", 학점: "1", 강의실: "과학실" }, { ...base, setTime, setClassroom }, time)).toEqual({ applied: 2, skipped: 0 });
  expect(setTime).toHaveBeenCalledWith(time);
  expect(setClassroom).toHaveBeenCalledWith("과학실");
  expect(applyCourseBasics({ 시간: "월 4교시" }, base, [])).toEqual({ applied: 0, skipped: 1 });
});
