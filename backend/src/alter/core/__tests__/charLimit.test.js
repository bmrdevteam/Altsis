import { keepWithin, charLimit, limitOf, overLimitNote, pastedLength, statedLimit } from "../charLimit.js";

const ASK = "학부모 안내문이랑, 문자로 보낼 건 공백 포함 80자 이내로 하나 써 줘.";
const text = (size) => "가나 ".repeat(size).slice(0, size - 1) + "다";

test.each([
  [ASK, { max: 80, sms: true, spaceless: false }],
  ["소개 글을 1,000자 이하로 써 줘", { max: 1000, sms: false, spaceless: false }],
  ["공백 제외 300자를 넘지 않게", { max: 300, sms: false, spaceless: true }],
])("넘으면 안 되는 수를 읽는다: %s", (said, limit) => expect(charLimit(said)).toEqual(limit));

test.each(["600자쯤 써 줘", "300~400자로", "한 줄에 20자 이내로", "제목은 30자 이내", "학생마다 200자 이내로", "한 명에 100자 이내씩", "50자 이내 하나, 90자 이내 하나", ""])("글 전체의 한도가 아니다: %s", (said) => expect(charLimit(said)).toBeNull());

test("제목 줄과 굵게 표시는 세지 않는다", () => {
  expect(pastedLength("# 안내\n\n**급식**이 없습니다")).toBe(8);
  expect(pastedLength("급식이 없습니다", true)).toBe(7);
});

test("함께 부탁한 안내문에는 문자의 한도를 대지 않는다", () => {
  expect(limitOf({ request: ASK, title: "도시락 안내", content: `# 도시락 안내\n\n## 대상\n${text(300)}` })).toBeNull();
  expect(overLimitNote({ request: ASK, title: "안내 문자", content: text(110) })).toContain("30자 넘습니다");
  expect(overLimitNote({ request: ASK, title: "안내 문자", content: text(80) })).toBe("");
});

test("고치는 턴에도 앞에서 정한 한도가 그 글에 이어진다", () => {
  const edit = { request: "15일로 바뀌었어. 둘 다 고쳐 줘", heard: ASK, title: "안내 문자" };
  expect(overLimitNote({ ...edit, prior: text(78), content: text(180) })).toContain("100자 넘습니다");
  expect(overLimitNote({ ...edit, prior: text(400), content: text(420) })).toBe("");
});

test("답이 말한 글자 수를 센 수로 적고, 넘으면 밝힌다", () => {
  const about = { request: ASK, title: "안내 문자" };
  expect(statedLimit("문자는 공백 포함 72자입니다.", { ...about, content: text(79) })).toBe("문자는 공백 포함 79자입니다.");
  const over = statedLimit("80자 이내로 맞춰 79자로 썼습니다.", { ...about, content: text(110) });
  expect(over).toContain("80자 이내로 맞춰 110자로");
  expect(over).toContain("110자로, 말씀하신 80자를 넘습니다");
  expect(statedLimit("3월 15일 안내입니다.", { request: "안내문 써 줘", content: text(50) })).toBe("3월 15일 안내입니다.");
});

test("날짜에 해를 덧붙여 한도를 넘으면 덧붙이기 전의 글을 둔다", () => {
  const before = { title: "안내 문자", content: text(78) };
  expect(keepWithin(before, { ...before, content: `2027. ${text(78)}` }, { request: ASK }).content).toBe(before.content);
  expect(keepWithin(before, { ...before, content: text(80) }, { request: ASK }).content).toBe(text(80));
});

describe("신청서의 한 칸에 정한 한도", () => {
  const request = "신청서 써 줘. 칸은 모임 소개(공백 포함 80자 이내), 운영 방법 3가지, 예산표.";
  const paper = (size) => `# 지원 신청서\n\n## 1. 모임 소개\n\n${text(size)}\n\n## 2. 운영 방법\n\n${text(300)}`;
  test("그 칸만 세고 전체 길이는 탓하지 않는다", () => {
    expect(charLimit(request)).toBeNull();
    expect(limitOf({ request, content: paper(70) })).toEqual({ name: "모임 소개", max: 80, real: 70 });
    expect(statedLimit("신청서를 썼습니다.", { request, content: paper(70) })).toBe("신청서를 썼습니다.");
    expect(overLimitNote({ request, content: paper(100) })).toContain("「모임 소개」 칸의 한도는 80자");
    expect(statedLimit("썼습니다.", { request, content: paper(100) })).toContain("「모임 소개」 칸은 100자로");
  });
  test("다음 말에서 그 칸만 줄이라고 해도 그 칸을 센다", () => {
    const edit = { request: "모임 소개도 60자 이내로 줄여 달래", heard: request, prior: paper(70) };
    expect(limitOf({ ...edit, content: paper(70) })).toMatchObject({ name: "모임 소개", max: 60, real: 70 });
    expect(limitOf({ ...edit, request: "날짜만 고쳐 줘", content: paper(90) })).toMatchObject({ max: 80, real: 90 });
  });
  test("칸의 제목을 굵은 글씨로 써도 그 칸을 세고, 칸을 찾지 못하면 전체를 탓하지 않는다", () => {
    const bold = `## 지원 신청서\n\n**1. 모임 소개** (80자 이내)\n\n${text(70)}\n\n**2. 운영 방법**\n\n${text(150)}`;
    expect(limitOf({ request, content: bold })).toEqual({ name: "모임 소개", max: 80, real: 70 });
    expect(limitOf({ request: "소개하는 말은 100자 이내로 줄여 줘", content: bold })).toBeNull();
  });
  test("그런 칸이 글에 없으면 재지 않는다", () => {
    expect(limitOf({ request, content: `# 지원 신청서\n\n${text(300)}` })).toBeNull();
  });
});
