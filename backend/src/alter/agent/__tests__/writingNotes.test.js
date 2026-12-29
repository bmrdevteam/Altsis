import { createFinalChecks } from "../finalChecks.js";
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

describe("관찰 메모로 글을 써 달라는 말에 붙는 안내", () => {
  const message = "종합 의견 초안 써 줘. 학생마다 300자 안팎.\n- 가온: 아침마다 먼저 와서 창문 염. 지각하지 않음\n- 나린: 다친 친구를 보건실에 데려감. 먼저 사과함";
  test("동작을 풀어 주면서 말한 분량에 맞추라고도 한다", () => {
    const text = TURN_NOTES.map((one) => (one.when.includes("관찰 메모") ? one.text({ message }) : "")).join("");
    expect(text).toContain("창문 연 동작");
    expect(text).toContain("말한 분량에 맞추세요");
    expect(text).toContain("300자는 문장 8개쯤");
    expect(text).toContain("메모 한 가지마다 두세 문장");
    expect(text).toContain("- 가온: 메모 2가지, 문장 6개까지만(메모가 모자람)");
  });
  test("사람마다 조건을 적은 말(상담 시간표)에는 붙지 않는다", () => {
    const schedule = "학부모 상담 시간표 짜 줘.\n- 가온: 월요일만 가능\n- 나린: 화요일은 안 됨\n- 다온: 화요일이나 수요일 15:00";
    expect(TURN_NOTES.map((one) => (one.when.includes("관찰 메모") ? one.text({ message: schedule }) : "")).join("")).toBe("");
  });
});

describe("메모로 쓴 글을 건넨 답", () => {
  const message = "관찰 메모로 과학 세특 초안 써 줘. 학생마다 250자 안팎.\n- 가온: 가설 세 번 고침, 집게로 바꿈\n- 나린: 모둠 기록 담당, 그림 그려서 설명";
  const byName = new Map([["save_course_evaluations", { readOnly: false }]]);
  const turn = { called: new Set(), read: new Set(), unread: () => [], userMessage: message, byName: { has: (n) => byName.has(n), get: (n) => byName.get(n), names: () => [...byName.keys()] } };
  const cannot = "멘토인 수업이 없어 평가 칸에 저장할 수 없습니다.";
  test("첫 문장이 저장할 수 없다여도 되돌리지 않는다", () => {
    expect(createFinalChecks().next(`${cannot}\n\n${"온도 변화 실험에서 가설을 세 번 고쳐 세우며 원인을 찾으려는 태도가 드러남. ".repeat(8)}`, turn)).toBeNull();
  });
  test("글 없이 할 수 없다고만 끝내면 전처럼 되돌린다", () => {
    expect(createFinalChecks().next(cannot, turn)?.id).toBe("read");
  });
});
