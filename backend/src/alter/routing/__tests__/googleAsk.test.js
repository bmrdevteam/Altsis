import { namesGoogle } from "../rules/googleAsk.js";

describe("namesGoogle", () => {
  test("연결한 구글 캘린더·드라이브를 짚은 말", () => {
    for (const message of [
      "다음 주 월요일 내 구글 캘린더 일정 알려 줘",
      "구글 드라이브에서 고른 학사일정 파일을 읽고 요약해 줘",
      "구글캘린더에 회의 넣어 줘",
      "구글 일정만 보여 줘",
      "Google Drive 파일 요약해 줘",
    ])
      expect(namesGoogle(message)).toBe(true);
  });

  test("Altsis 일정·드라이브나 다른 구글 서비스를 말한 것은 아니다", () => {
    for (const message of ["다음 주 월요일 내 일정 알려 줘", "내 드라이브에 새 파일로 저장해 줘", "구글 클래스룸 수업 연결해 줘", "구글 로그인이 안 돼요", "", null]) expect(namesGoogle(message)).toBe(false);
  });
});
