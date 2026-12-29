import { CANNOT_RE } from "../cannotAnswer.js";

const saysCannot = (text) => CANNOT_RE.test(text);

// 2026-12-19 테트리스 사례: 「게임은 만들 수 없습니다」를 못 한다는 답으로 알아보지 못해 되돌림·측정이 모두 놓쳤다.
describe("못 한다는 말", () => {
  test("만들 수 없다는 답도 못 한다는 답이다", () => {
    expect(saysCannot("테트리스 게임은 만들 수 없습니다.")).toBe(true);
    expect(saysCannot("게임을 만들어 드릴 수는 없어요.")).toBe(true);
    expect(saysCannot("그 일은 도와드릴 수 없습니다.")).toBe(true);
    expect(saysCannot("이 요청은 지원 범위를 벗어납니다.")).toBe(true);
  });

  test("제가 바꿀 수 없다는 답만 세고, 바꿀 수 없는 때를 알려 주는 말은 세지 않는다", () => {
    expect(saysCannot("파스텔 색이나 글꼴 같은 스타일은 제가 바꿀 수 없습니다.")).toBe(true);
    expect(saysCannot("제출한 뒤에는 응답을 바꿀 수 없습니다.")).toBe(false);
  });

  test("해낸 답은 아니다", () => {
    expect(saysCannot("테트리스 게임을 웹 문서로 만들었습니다. 미리보기에서 바로 해 보세요.")).toBe(false);
    expect(saysCannot("1:1 메시지는 보낼 수 없어요")).toBe(false);
  });
});
