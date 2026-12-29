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

test("앞 답에 없던 말을 했다고 고백하는 문장을 뺀다(2026-12-29 ch-12d·10b)", () => {
  const seen = "2027년으로 바꾸면 체육대회가 토요일이 됩니다.\n반으로 줄여 줘";
  expect(withoutInventedSlip('이전 답에서 "만들었습니다"라고 한 것은 사실이 아니었습니다. 그때는 문서를 만들지 않았고, 지금 가정통신문을 카드로 만들었습니다.', seen)).toBe("지금 가정통신문을 카드로 만들었습니다.");
  expect(withoutInventedSlip("문서를 줄여 새로 냈습니다. 이전 답에서 줄였다고 했던 내용은 실제로 반영되지 않은 상태였습니다.", seen)).toBe("문서를 줄여 새로 냈습니다.");
  const real = "이전 답에서 줄였다고 했던 내용은 반영되지 않았습니다. 이번에 줄였습니다.";
  expect(withoutInventedSlip(real, `${seen}\n글을 반으로 줄였습니다.`)).toBe(real);
});

test("「앞서 고쳤다고 말씀드렸지만」도 앞에 그런 말이 없으면 빼고, 스스로 한 점검 줄도 뺀다(ch-07c·09a)", () => {
  const seen = "보고서를 만들었습니다.\n요일이 틀렸어. 다시 맞춰 줘";
  expect(withoutInventedSlip('보고서를 다시 맞췄습니다. 앞서 "고쳤습니다"라고 말씀드렸지만 실제로는 문서를 고치지 않은 상태였고, 이번에 고쳤습니다.', seen)).toBe("보고서를 다시 맞췄습니다.");
  const real = "앞서 만들었다고 말씀드렸지만 표는 넣지 않았습니다.";
  expect(withoutInventedSlip(real, seen)).toBe(real);
  const booked = "앞서 정한 날은 비가 오지 않지만 우산을 챙기세요.";
  expect(withoutInventedSlip(booked, seen)).toBe(booked);
  expect(withoutRetake("Hidden line check: none needed.\n\n시간표를 만들었습니다.")).toBe("시간표를 만들었습니다.");
});

test("「만들어졌다고 말씀드렸지만 실제로는 카드가 없었습니다」도 앞에 그런 말이 없으면 뺀다(ch-18d)", () => {
  const seen = "운영안을 문서로 만들었습니다.\n들샘고용으로 4주로 줄여 줘";
  expect(withoutInventedSlip("앞서 문서가 만들어졌다고 말씀드렸지만 실제로는 카드가 없었습니다. 지금 운영안을 만들었습니다.", seen)).toBe("지금 운영안을 만들었습니다.");
});
