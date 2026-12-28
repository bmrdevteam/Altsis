import { fixCharCounts } from "../charCount.js";

const lines = ["1. 가나다 라마.", "2. 바사 아자차.", "3. 카타 파하."];
// 본문: 7 + 7 + 6 = 20자(공백 제외 17자). 줄바꿈 2개를 넣으면 22, 번호(3자씩)까지 넣으면 31
describe("말한 글자 수를 다시 센다(#2980)", () => {
  it("줄바꿈이나 번호를 넣어 센 수를 고친다", () => {
    for (const wrong of [22, 23, 29, 31]) expect(fixCharCounts(`${lines.join("\n")}\n\n공백 포함 ${wrong}자, 공백 제외 23자입니다.`)).toContain("공백 포함 20자, 공백 제외 17자입니다.");
  });
  it("맞는 수와, 어느 글의 수인지 모르는 수는 두어 둔다", () => {
    for (const said of ["공백 포함 20자, 공백 제외 17자", "공백 포함: 57자", "공백 포함 250자 안팎"]) expect(fixCharCounts(`${lines.join("\n")}\n\n${said}`)).toContain(said);
    expect(fixCharCounts("세 줄을 넣었습니다.")).toBe("세 줄을 넣었습니다.");
  });
  it("센 글이 문서에만 있어도 고친다", () => {
    expect(fixCharCounts("- 공백 포함: 22자", ["- 공백 포함: 22자", `# 안내\n\n${lines.join("\n")}`])).toBe("- 공백 포함: 20자");
  });
  it("답에 다시 적은 목록이 하나뿐이고 수가 가까우면 그 목록을 센다", () => {
    expect(fixCharCounts(`- 공백 포함 18자, 공백 제외 16자\n\n${lines.join("\n")}`)).toContain("공백 포함 20자, 공백 제외 17자");
    expect(fixCharCounts(`- 공백 포함 18자\n\n${lines.join("\n")}\n\n1. 다른 목록\n2. 또 하나`)).toContain("공백 포함 18자");
  });
});

it("이름표 아래 글의 어림수(약 N자)를 다시 센다", () => {
  const body = "가".repeat(191);
  expect(fixCharCounts(`**가온** (약 250자)\n${body}`)).toBe(`**가온** (약 190자)\n${body}`);
  expect(fixCharCounts(`**가온** (약 200자)\n\n${body}`)).toContain("(약 200자)");
  expect(fixCharCounts("**가온** (약 250자)\n\n1. 목록")).toContain("(약 250자)");
});

test("굵은 이름표 안에 적은 어림수도 다시 센다(office33 of-notice-pack)", () => {
  const sms = "[햇살중] 1/15(금) 겨울 생태체험 08:40 정문집합, 16:30 도착. 참가비 12,000원(버스·점심 포함). 1/8(금)까지 담임께 회신.";
  expect(fixCharCounts(`**문자용 요약 (약 40자)**\n${sms}`)).toBe(`**문자용 요약 (약 ${Math.round(sms.length / 10) * 10}자)**\n${sms}`);
  expect(fixCharCounts(`**문자용 요약 (약 80자)**:\n${sms}`)).toContain("(약 80자)");
});
