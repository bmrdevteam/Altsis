import { dropCardTags } from "../pendingCard.js";

describe("대화 기록의 카드 결과 줄(#1238)", () => {
  test("기록에 붙는 카드 결과 줄을 답에서 뺀다", () => {
    expect(dropCardTags("이름을 바꿨습니다. [확인 카드: 사용자가 눌러 반영함]")).toBe("이름을 바꿨습니다.");
    expect(dropCardTags("[확인 카드: 사용자가 눌러 반영함]\n\n\n\n다음 단계입니다.")).toBe("다음 단계입니다.");
    expect(dropCardTags("[확인 카드] 아래 확인 카드를 누르면 저장됩니다.")).toBe("아래 확인 카드를 누르면 저장됩니다.");
    expect(dropCardTags("카드 없음")).toBe("카드 없음");
  });
});
