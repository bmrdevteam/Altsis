import { blanksIn, tellBlanks, tellsCells } from "../docBlanks.js";

test("비운 칸의 이름", () => {
  expect(
    blanksIn("- **준비물**: (선생님이 채움)\n| 단원 | (선생님이 채움) |\n본문"),
  ).toEqual(["준비물", "단원"]);
  expect(blanksIn("- **출발**: 오전 10시 (장소: (선생님이 채움))")).toEqual(["장소"]);
  expect(blanksIn("- 09:55 수업 진행 여부: (선생님이 채움)")).toEqual(["09:55 수업 진행 여부"]);
  const week = "| 요일 | 수업 | 차시 |\n|---|---|---|\n| 월 | 과학 | (선생님이 채움) |\n| 화 | 국어 | (선생님이 채움) |";
  expect(blanksIn(week)).toEqual(["차시"]); // 줄마다 비운 열은 열 이름으로 한 번만
  expect(blanksIn("| 구분 | 1안 | 2안 |\n|---|---|---|\n| 장소 | (선생님이 채움) | 강당 |")).toEqual(["장소"]);
  expect(blanksIn("가장 먼저 할 일은 (선생님이 채움)입니다.")).toEqual(["가장 먼저 할 일"]);
  const row = "| 일 | 기한 |\n|---|---|\n| (선생님이 채움) | (선생님이 채움) |";
  expect(blanksIn(`# 인수인계서\n\n## 지금 하고 있는 일\n\n${row}`)).toEqual(["지금 하고 있는 일"]); // 줄 전체를 비운 표
  expect(blanksIn("※ 단원별 시기는 (선생님이 채움)")).toEqual([]);
});

test("문서에 있는 빈칸만 한 번 알리고, 다시 부르면 바뀐 문서의 것으로 바꾼다", () => {
  const first = tellBlanks("초안을 만들었습니다.", "- 장소: (선생님이 채움)\n- 인원: (선생님이 채움)");
  expect(first).toContain("장소, 인원");
  const again = tellBlanks(`${first}\n\n덧붙인 말`, "- 장소: (선생님이 채움)\n- 인원: 12명");
  expect(again.split("비워 둔 칸")).toHaveLength(2);
  expect(again).not.toContain("인원");
  expect(again).toContain("덧붙인 말");
  expect(tellBlanks(first, "- 장소: 강당")).toBe("초안을 만들었습니다.");
});

test("한 줄에 가운뎃점으로 이어 적은 빈칸은 하나씩 센다", () => {
  expect(blanksIn("햇살중학교 · 일시 (선생님이 채움) · 장소 (선생님이 채움)")).toEqual(["일시", "장소"]);
  expect(blanksIn("일시: (선생님이 채움) · 장소: (선생님이 채움)")).toEqual(["일시", "장소"]);
  expect(blanksIn("이름 · 반: (선생님이 채움)")).toEqual(["이름 · 반"]);
});

test("빗금이나 쉼표로 이은 빈칸도 하나씩 세고, 번호뿐인 이름은 말하지 않는다", () => {
  expect(blanksIn("- 넘기는 사람: (선생님이 채움) / 받는 사람: (선생님이 채움)")).toEqual(["넘기는 사람", "받는 사람"]);
  expect(blanksIn("넘기는 사람: (선생님이 채움) 및 받는 사람: (선생님이 채움)")).toEqual(["넘기는 사람", "받는 사람"]);
  expect(blanksIn("일시 및 장소: (선생님이 채움)")).toEqual(["일시 및 장소"]);
  expect(blanksIn("일시: (선생님이 채움), 장소: (선생님이 채움)")).toEqual(["일시", "장소"]);
  expect(blanksIn("준비물, 간식: (선생님이 채움)")).toEqual(["준비물, 간식"]);
  expect(blanksIn("**1. (선생님이 채움)**\n- 결정: (선생님이 채움)")).toEqual(["결정"]);
});

test("말 가운데를 비운 줄은 마지막 문장의 말만 이름이다", () => {
  expect(blanksIn("이어서 감사패를 전하겠습니다. 감사패는 (선생님이 채움)가 전해 드리겠습니다.")).toEqual(["감사패"]);
  expect(blanksIn("1. 일시: (선생님이 채움)")).toEqual(["일시"]);
});

test("칸 이름을 대며 값을 알려 준 말을 알아본다", () => {
  const doc = "# 회의록\n\n- **일시**: 1월 5일\n- **장소**: 교무실\n- 안건: (선생님이 채움)";
  expect(tellsCells("안건은 겨울 캠프 예산이야.", doc)).toBe(true); // 비워 둔 칸
  expect(tellsCells("일시는 1월 6일, 장소는 도서관이야.", doc)).toBe(true); // 채운 칸 둘
  expect(tellsCells("장소가 멀어서 힘들었어.", doc)).toBe(false);
});

test("글 자신을 가리키는 말은 칸 이름으로 알리지 않는다", () => {
  expect(blanksIn("**시행일** (선생님이 채움)부터\n\n이 규정은 (선생님이 채움)부터 시행합니다.\n- 이 수업의 목표: (선생님이 채움)")).toEqual(["시행일", "이 수업의 목표"]);
});
