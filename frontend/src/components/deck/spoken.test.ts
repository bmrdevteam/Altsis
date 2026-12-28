import { spoken } from "./DeckView";

test("읽어 주는 글에서 제목·목록·표의 표시를 뺀다", () => {
  expect(spoken("## 무대 준비\n- 부스 신청\n| 담당 |  | 날짜 |\n| --- | --- | --- |\n| 가온 |  |  |")).toBe("무대 준비\n부스 신청\n담당, 날짜\n가온");
});
