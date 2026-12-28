import { withoutInventedSlip, withoutRetake } from "../rules/earlierSlip.js";

const seen = "합계 2,115,000원(금이백일십일만오천원) 붙임 산출 내역 1부. 끝.";

test("앞 카드에 없던 잘못을 있었다는 문장만 뺀다", () => {
  const text = "- 한글 금액: 「금이백일십일만오천원」으로 적었습니다. 앞 카드에는 「일」이 빠진 「금이백십일만오천원」으로 되어 있어서 바로잡았습니다.\n- 붙임 두 건을 더했습니다.";
  expect(withoutInventedSlip(text, seen)).toBe("- 한글 금액: 「금이백일십일만오천원」으로 적었습니다.\n- 붙임 두 건을 더했습니다.");
});

test("앞 카드에 정말 있던 말이면 그대로 둔다", () => {
  const text = "앞 카드에는 「금이백일십일만 오천원」으로 잘못 적혀 있어서 바로잡았습니다.";
  expect(withoutInventedSlip(text, seen)).toBe(text);
  expect(withoutInventedSlip("앞 문서의 「준비물」 줄을 그대로 두었습니다.", seen)).toBe("앞 문서의 「준비물」 줄을 그대로 두었습니다.");
});

test("한국어 답에 끼인 영어 자기 정정은 다시 쓴 답만 남긴다", () => {
  expect(withoutRetake("확인 카드를 만들었습니다.\n\nWait, the first sentence needs correcting. Here is the corrected answer:\n\n임시 저장 카드를 만들었습니다.")).toBe("임시 저장 카드를 만들었습니다.");
  const english = "Here is the corrected answer:\n\nThe card is ready.";
  expect(withoutRetake(english)).toBe(english);
});
