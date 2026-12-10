import { looksLikeCannot } from "../cannotAnswer.js";

describe("못 한다는 답 알아보기", () => {
  test("기능·대행을 못 한다는 답은 빠진 기능 후보로 본다", () => {
    expect(looksLikeCannot("채점이나 제출은 제가 대신할 수 없어요.")).toBe(true);
    expect(looksLikeCannot("이 기능은 지원하지 않습니다.")).toBe(true);
    expect(looksLikeCannot("1:1 메시지는 보낼 수 없어요")).toBe(false);
  });

  test("일을 해낸 답은 아니다", () => {
    expect(looksLikeCannot("채점 초안을 채웠습니다. 확인 후 저장해 주세요.")).toBe(false);
  });
});
