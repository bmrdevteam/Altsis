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

describe("이름표에 적은 어림수(chain ch-25a·ch-10d)", () => {
  const one = "용수철 상수를 구하는 실험을 네 번 되풀이하며 오차를 줄여 감. ".repeat(3).trim();
  test("가로줄로 끝을 그은 글은 문단을 모두 세고, 가로줄 뒤의 말은 세지 않는다", () => {
    const body = `${one}\n\n${one}\n\n---\n\n더 알려 주시면 늘리겠습니다.`;
    const real = Math.round((one.length * 2) / 10) * 10;
    expect(fixCharCounts(`**세특 초안 (약 100자)**\n\n${body}`)).toBe(`**세특 초안 (약 ${real}자)**\n\n${body}`);
    expect(fixCharCounts(`**세특 초안 (약 ${real}자)**\n\n${body}`)).toContain(`약 ${real}자`);
  });
  test("어디까지가 그 글인지 모르면 맞는 수는 두고 틀린 수는 뺀다", () => {
    const body = `${one}\n\n${one}\n\n더 알려 주시면 늘리겠습니다.`;
    const right = `**초안 (수정, 약 ${one.length * 2}자)**\n\n${body}`;
    expect(fixCharCounts(right)).toBe(right);
    expect(fixCharCounts(`**초안 (수정, 약 900자)**\n\n${body}`)).toBe(`**초안 (수정)**\n\n${body}`);
    expect(fixCharCounts(`**초안 (약 900자)**\n\n${body}`)).toBe(`**초안**\n\n${body}`);
  });
  test("괄호 안에 다른 말이 있어도 읽는다", () => {
    const real = Math.round(one.length / 10) * 10;
    for (const word of ["공백 포함 ", "수정, "]) expect(fixCharCounts(`문자 (${word}약 400자):\n\n${one}`)).toBe(`문자 (${word}약 ${real}자):\n\n${one}`);
    expect(fixCharCounts(`학부모께 보낼 문자입니다(약 400자).\n\n${one}`)).toBe(`학부모께 보낼 문자입니다(약 ${real}자).\n\n${one}`);
    const bare = `문자 (공백 제외 약 60자):\n\n${one}`;
    expect(fixCharCounts(bare)).toBe(bare);
  });
  test("글 아래에 적은 「이 글은 약 N자」가 위의 글보다 크면 센 수와 읽는 시간으로 다시 쓴다", () => {
    const talk = Array.from({ length: 6 }, () => "텃밭 흙을 재어 보니 산도가 자리마다 달랐습니다. 심기 전에 여러 곳을 떠서 재어 보면 좋겠습니다.").join("\n\n");
    const n = Math.round(talk.replace(/\n\n/g, "").length / 10) * 10;
    const answer = (told) => `회의에서 읽을 글입니다.\n\n${talk}\n\n---\n\n${told}`;
    expect(fixCharCounts(answer("이 글은 약 1,100자로, 천천히 읽으면 4분 안팎입니다. 5분에는 못 미칩니다."))).toBe(answer(`이 글은 약 ${n}자로, 소리 내어 읽으면 1분쯤 걸립니다. 5분에는 못 미칩니다.`));
    expect(fixCharCounts(answer("현재 글은 약 900자입니다."))).toBe(answer(`현재 글은 약 ${n}자입니다.`));
    const right = answer(`이 글은 약 ${n}자입니다.`);
    expect(fixCharCounts(right)).toBe(right);
  });
});
