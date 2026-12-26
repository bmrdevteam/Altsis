import { askedLength, lengthMiss } from "../docLength.js";

const para = (n) => "가".repeat(n);

describe("부탁한 분량과 견주기", () => {
  it("글 전체의 분량 하나를 말했을 때만 본다", () => {
    expect(askedLength("읽기 자료 써 줘. 600자쯤")).toBe(600);
    expect(askedLength("1,200자 안팎으로 써 줘")).toBe(1200);
    expect(askedLength("학생마다 300자 안팎")).toBe(0);
    expect(askedLength("본문 600자, 요약 200자")).toBe(0);
    expect(askedLength("제목은 50자")).toBe(0);
    expect(askedLength("안내문 써 줘")).toBe(0);
  });
  it("줄글이 넘치거나 글이 모자라면 센 값을 준다", () => {
    expect(lengthMiss("600자쯤", `# 제목\n\n${para(700)}`)).toEqual({ asked: 600, real: 700 });
    expect(lengthMiss("600자쯤", para(300))).toEqual({ asked: 600, real: 300 });
  });
  it("제목과 덧붙인 물음 때문에는 걸리지 않는다", () => {
    expect(lengthMiss("600자쯤", `# 제목\n\n${para(600)}\n\n**생각해 볼 질문**\n1. ${para(80)}\n2. ${para(80)}`)).toBeNull();
  });
});
