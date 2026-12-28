import { fixWrongWeekdays, groundWeekdays, yearOnOtherYearDates } from "../koDates.js";

const now = new Date("2026-12-28T03:00:00Z");
const said = "우리 반이 배추흰나비를 기른 기록이야. 4월 12일 알을 봄";

test("이미 겪은 일의 기록에는 다음 해와 그 요일을 붙이지 않는다", () => {
  const text = "4월 12일 알을 보았어요.";
  expect(groundWeekdays(text, { now, insertMissing: true, said }).text).toBe(text);
  const fixed = fixWrongWeekdays("4월 12일(월)", now, undefined, said).text;
  expect(fixed).toBe("4월 12일(일)");
  expect(yearOnOtherYearDates(fixed, now, undefined, said).text).toBe(fixed);
});

test("앞으로 할 일이 적히는 기록과 안내는 전처럼 가까운 해로 본다", () => {
  for (const other of ["학부모회 회의한 기록이야. 4월 12일 행사", "4월 12일 체험학습 안내문", "기록지 양식 만들어 줘. 4월 12일"])
    expect(groundWeekdays("4월 12일에 만나요", { now, insertMissing: true, said: other }).text).toBe("4월 12일(월)에 만나요");
});

test("화면·개인·시간·사진 기록은 겪은 일을 말한 것이 아니다", () => {
  const history = "[작성한 문서「안내문」. 이 대괄호 줄은 화면 기록이라 답·문서 제목·본문에 쓰지 않음]";
  for (const other of [history, "개인 기록 표를 만들어 줘", "운동 시간 기록장 만들어 줘", "우리 아이 사진 기록을 정리해 줘"])
    expect(fixWrongWeekdays("2월 16일(월)", now, undefined, other).text).toBe("2월 16일(화)");
});
