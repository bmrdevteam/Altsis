import type { ChatMessage } from "./chatMessage";
import { draftParts } from "./draftParts";

const answer = (draft: unknown): ChatMessage =>
  ({ id: "m1", role: "assistant", content: "만들었습니다.", draft, confirmation: { id: "c1" } } as unknown as ChatMessage);
const deck = { kind: "deck", title: "물의 순환", pages: [] };
const sheet = { kind: "sheet", title: "관찰 기록표", ops: [], fresh: true };
const doc = (title: string) => ({ kind: "document", title, content: title });

describe("한 답에 초안이 여럿", () => {
  it("발표와 시트를 저마다 한 줄로 나누고, 확인 카드는 마지막 것에만 둔다", () => {
    const parts = draftParts(answer({ ...sheet, earlier: [deck] }));
    expect(parts.map(({ id, draft }) => [id, (draft as { kind?: string }).kind])).toEqual([
      ["m1#0", "deck"],
      ["m1", "sheet"],
    ]);
    expect(parts.map(({ confirmation }) => Boolean(confirmation))).toEqual([false, true]);
  });

  it("글 문서끼리는 문서 카드가 함께 그리니 나누지 않는다", () => {
    const only = answer({ ...doc("회신서"), earlier: [doc("안내문")] });
    expect(draftParts(only)).toEqual([only]);
    const mixed = draftParts(answer({ ...doc("회신서"), earlier: [doc("안내문"), sheet] }));
    expect(mixed.map(({ id }) => id)).toEqual(["m1#0", "m1"]);
    expect((mixed[1].draft as { earlier?: { title: string }[] }).earlier?.map(({ title }) => title)).toEqual(["안내문"]);
  });

  it("초안이 하나거나 없으면 답 그대로다", () => {
    for (const one of [answer(deck), answer(null)]) expect(draftParts(one)).toEqual([one]);
  });
});
