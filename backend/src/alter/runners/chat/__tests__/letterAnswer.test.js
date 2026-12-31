import { letterAnswer } from "../letterAnswer.js";

const letter = { kind: "document", title: "오세영 선생님께 보내는 톡", content: "오세영 선생님, 오늘 회의에서 정한 것 알려 드려요.\n소풍은 4월 16일이에요.", writeMode: "create" };
const said = "「오세영 선생님께 보내는 톡」 문서 초안을 만들었습니다.\n\n회의록에는 옛 날짜가 남아 있습니다.";
const ask = "못 온 오세영 선생님께 보낼 톡 써 줘. 네 줄 안으로.";

test("새로 쓴 짧은 톡은 카드가 아니라 답에 글로 보이고, 함께 알릴 말은 아래에 남는다", () => {
  const out = letterAnswer({ draft: letter, text: said, usage: 1 }, ask);
  expect(out.draft).toBeNull();
  expect(out.text.startsWith("오세영 선생님, 오늘")).toBe(true);
  expect(out.text).toContain("옛 날짜가 남아");
  expect(out.text).not.toContain("문서 초안을");
  expect(out.usage).toBe(1);
});

test("문서로 부르는 글, 꼴이 있는 글, 고친 문서, 문서로 달라는 말은 카드로 둔다", () => {
  const kept = (change, message = ask) => {
    const out = { draft: { ...letter, ...change }, text: said };
    expect(letterAnswer(out, message)).toBe(out);
  };
  kept({ title: "봄 소풍 안내문" });
  kept({ content: "# 알림\n내용" });
  kept({ content: "장소: (선생님이 채움)" });
  kept({ content: "가".repeat(501) });
  kept({ writeMode: "refine" });
  kept({ revises: "옛 이름" });
  kept({ earlier: [letter] });
  kept({}, "이걸 문서로 만들어 줘");
  kept({}, "가정통신문 써 줘");
  expect(letterAnswer(undefined, ask)).toBeUndefined();
});
