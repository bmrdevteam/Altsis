import { listsPeopleTimes, sharedTimesNote } from "../sharedTimes.js";

describe("여러 사람의 시간이 적힌 말(office31 of-meeting-slot)", () => {
  test("사람마다 안 되는 때를 늘어놓으면 칸마다 세게 한다", () => {
    const message = "한 시간 회의 잡아 줘.\n김: 월 13-15 수업, 화 안 됨\n이: 월 16-17 상담, 수 13-14 수업\n- 박 선생님: 목 14:00~15:00 수업, 금 괜찮음";
    expect(sharedTimesNote(message)).toContain("run_code");
  });

  test("행사 일정표·수업 단계·두 사람은 아니다", () => {
    expect(listsPeopleTimes("등교: 08:30-09:00\n수업: 09:00-12:00\n점심: 12:00-13:00")).toBe(false);
    expect(listsPeopleTimes("1교시: 09:00-09:45, 국어\n2교시: 09:55-10:40, 수학\n3교시: 10:50-11:35, 영어")).toBe(false);
    expect(listsPeopleTimes("김: 월 13-15, 화 안 됨\n이: 월 16-17, 수 13-14")).toBe(false);
    expect(sharedTimesNote("")).toBe("");
  });
});
