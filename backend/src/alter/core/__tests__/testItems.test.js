import { askedLength, lengthLine, lengthMiss, spokenMinutes, spokenNote } from "../docLength.js";
import { askedOptions, itemsOnPaper, optionMiss, testItemsNote } from "../testItems.js";

describe("문항과 활동지의 짜임", () => {
  const five = "1. 옳은 것은?\n① 가\n② 나\n③ 다\n④ 라\n⑤ 마";
  const four = "2. 옳은 것은? ① 가 ② 나 ③ 다 ④ 라";
  test("오지선다인데 보기가 넷인 문항을 찾는다", () => {
    expect(askedOptions("오지선다 4개, 서술형 1개")).toBe(5);
    expect(askedOptions("사지선다랑 오지선다 섞어서")).toBe(0);
    expect(optionMiss("오지선다로 2문항", `${five}\n${four}`)).toContain("4개인 문항이 1개");
    expect(optionMiss("오지선다로 2문항", `${five}\n정답 ②. ①·②·④는 경도에 대한 말`)).toBe("");
    expect(optionMiss("문항 2개", four)).toBe("");
  });
  test("활동지에는 칸의 답을 앞에 적지 말라고, 문항에는 답이 하나인지 보라고 알린다", () => {
    expect(testItemsNote("보충 활동지 만들어 줘")).toContain("x라 하면");
    expect(testItemsNote("문항 5개 만들어 줘")).toContain("하나뿐");
    expect(testItemsNote("문항 5개 만들어 줘")).toContain("고루 둡니다");
    expect(testItemsNote("문항 1개. 1번: 맞는 것은? ① 가 ② 나 ③ 다 ④ 라")).not.toContain("고루 둡니다");
    expect(testItemsNote("가정통신문 써 줘")).toBe("");
  });
});

test("활동에 올린다는 말이 없는 문항은 문서로 쓴다", () => {
  expect(itemsOnPaper("중1 사회 문항 5개 만들어 줘. 정답과 해설도")).toBe(true);
  expect(itemsOnPaper("활동지에 넣을 문항 3개")).toBe(true);
  expect(itemsOnPaper("퀴즈 활동 5문항 만들어 줘")).toBe(false);
  expect(itemsOnPaper("보드에 문항 5개 올려 줘")).toBe(false);
  expect(itemsOnPaper("안내문 써 줘")).toBe(false);
});

describe("말하는 시간으로 정한 분량", () => {
  test("5분 동안 읽을 글은 1,500자쯤이다", () => {
    const said = "이걸로 교사 회의에서 5분 동안 읽을 전달 글 써 줘";
    expect(spokenMinutes(said)).toBe(5);
    expect(spokenNote(said)).toContain("1,500자");
    expect(spokenNote(said)).not.toContain("write_document");
    expect(spokenNote(said, true)).toContain("write_document로 문서에");
    expect(lengthMiss(said, "가".repeat(770))).toEqual({ asked: 1500, real: 770 });
    expect(lengthMiss(said, "가".repeat(1400))).toBeNull();
  });
  test("「5분쯤 되는 여는 말 대본」도 말하는 시간이고, 함께 부탁한 안내문의 분량은 아니다", () => {
    const said = "1) 단톡방 안내. 17명\n2) 5분쯤 되는 여는 말 대본. 인사와 약속\n모임은 18시 30분이야";
    expect(spokenMinutes(said)).toBe(5);
    expect(spokenNote(said)).toContain("온전한 문장");
    expect(lengthMiss(said, "가".repeat(700), "여는 말 대본")).toEqual({ asked: 1500, real: 700, aloud: true });
    expect(lengthMiss(said, "가".repeat(700), "단톡방 안내")).toBeNull();
    expect(spokenMinutes("45분 수업 대본 써 줘")).toBe(0);
    expect(spokenMinutes("모임이 18시 30분으로 바뀌었어. 대본 고쳐 줘")).toBe(0);
  });
  test("대본이라는 말이 시간 앞에 있거나 「읽을 대본」이어도 대본의 안내가 붙는다", () => {
    for (const said of ["체육대회 개회식 사회 대본 3분짜리로 써 줘", "3분 동안 읽을 대본 써 줘", "3분짜리 대본으로 다시 써 줘"]) {
      expect(spokenNote(said)).toContain("나와 주세요");
      expect(askedLength(said)).toBe(900);
    }
    expect(spokenMinutes("대본 써 줘, 회의는 3분 뒤야")).toBe(0);
  });
  test("시간을 정한 대본은 제목과 무대 지시, 말하는 사람 이름을 빼고 읽을 말만 센다", () => {
    const script = (size) => `# 개회식 대본\n*낭독 시간: 약 3분*\n\n## 1. 개회 (모두 일어선다)\n**사회자:** ${"가".repeat(size)}\n(잠시 멈춤 ${"나".repeat(300)})\n| 순서 | 시간 |\n|---|---|`;
    const said = "개회식에서 3분 동안 읽을 대본 써 줘";
    expect(lengthMiss(said, script(570), "개회식 대본")).toEqual({ asked: 900, real: 570, aloud: true });
    expect(lengthLine(lengthMiss(said, script(570), "개회식 대본"))).toContain("읽을 말만 570자");
    expect(lengthMiss(said, script(800), "개회식 대본")).toBeNull();
  });
  test("수업 시간이나 회의 시간은 글의 분량이 아니다", () => {
    expect(askedLength("도입 5분, 읽을 거리 10분으로 수업안 써 줘")).toBe(0);
    expect(askedLength("45분 수업안 써 줘")).toBe(0);
  });
});
