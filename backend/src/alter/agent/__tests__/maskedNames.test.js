import { TURN_NOTES } from "../turnNotes/notes.js";

const note = TURN_NOTES.find((one) => one.id === "masked-names");
const memo = [
  "12/21(월) 가온: 3교시에도 지각. 내일부터 등교 시간 기록표를 써 보기로 함.",
  "12/22(화) 나래: 준비물을 두 번 안 가져옴. 보호자께 문자 보냄.",
  "12/24(목) 다솜: 보건실 다녀옴. 체육은 쉬기로 함.",
].join("\n");

describe("붙여 준 글의 이름을 기호로 가려 달라는 말에 붙는 안내", () => {
  test("글을 붙여 주고 기호 범위를 말했을 때만 붙는다", () => {
    expect(note.applies({ message: `학생 이름만 A~C로 바꿔 줘.\n${memo}` })).toBe(true);
    expect(note.applies({ message: `이 메모를 표로 정리해 줘.\n${memo}` })).toBe(false);
    expect(note.applies({ message: "A~C반 시간표 보여 줘" })).toBe(false);
    expect(note.text({})).toContain("대응표");
  });
});
