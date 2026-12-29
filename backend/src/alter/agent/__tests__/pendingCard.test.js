import { dropCardTags } from "../pendingCard.js";

describe("대화 기록의 카드 결과 줄(#1238)", () => {
  test("기록에 붙는 카드 결과 줄을 답에서 뺀다", () => {
    expect(dropCardTags("이름을 바꿨습니다. [확인 카드: 사용자가 눌러 반영함]")).toBe("이름을 바꿨습니다.");
    expect(dropCardTags("[확인 카드: 사용자가 눌러 반영함]\n\n\n\n다음 단계입니다.")).toBe("다음 단계입니다.");
    expect(dropCardTags("[확인 카드] 아래 확인 카드를 누르면 저장됩니다.")).toBe("아래 확인 카드를 누르면 저장됩니다.");
    expect(dropCardTags("카드 없음")).toBe("카드 없음");
  });

  test("기록에 붙는 보인 보기 줄을 따라 쓴 것도 답에서 뺀다(#2728)", () => {
    expect(dropCardTags("이렇게 진행하겠습니다.\n\n[보인 보기] 진행")).toBe("이렇게 진행하겠습니다.");
    expect(dropCardTags("어느 보드인가요? [보인 보기] 1학년(ref abc) / 2학년(ref def)\n\n골라 주세요.")).toBe("어느 보드인가요?\n\n골라 주세요.");
    expect(dropCardTags("[보인 보기] 진행")).toBe("");
  });
});
