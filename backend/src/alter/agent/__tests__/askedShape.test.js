import { jest } from "@jest/globals";
import { matchAskedShape } from "../askedShape.js";

const TEXT = `**독서 기록 초안**

1. 『바람의 지도』(소설): 떠난 주인공에게 편지를 씀.
2. 『숫자로 보는 숲』(과학): 나무 나이 재는 법을 그림으로 그려 발표함.
1. 『골목의 재판』(사회): 판결에 반대하는 글을 한 쪽 쓰고 친구들 앞에서 읽음.`;
const reply = (data) => jest.fn(async () => ({ text: JSON.stringify(data) }));
const unmet = { ask: "번호는 처음부터 다시", seen: "1, 2, 1", ok: false };
const match = (data, message = "번호는 처음부터 다시 매겨 줘") => matchAskedShape({ text: TEXT, message, generate: reply(data) });

describe("부탁한 꼴 대조(askedShape.js)", () => {
  test("지켜지지 않은 부탁의 줄만 고친다. 줄 앞 번호는 새로 매길 수 있다", async () => {
    const out = await match({ asks: [unmet], edits: [{ find: "1. 『골목", replace: "3. 『골목" }] });
    expect(out).toBe(TEXT.replace("1. 『골목", "3. 『골목"));
  });

  test("사용자가 하지 않은 말을 들거나, 다 지켰거나, 없던 수를 들여오거나, 일부만 들어가는 고침은 받지 않는다", async () => {
    const edits = [{ find: "1. 『골목", replace: "3. 『골목" }];
    expect(await match({ asks: [unmet], edits }, "독서 기록 써 줘")).toBe(TEXT);
    expect(await match({ asks: [{ ...unmet, ok: true }], edits })).toBe(TEXT);
    expect(await match({ asks: [unmet], edits: [{ find: "한 쪽 쓰고", replace: "7쪽 쓰고" }] })).toBe(TEXT);
    expect(await match({ asks: [unmet], edits: [...edits, { find: "없는 글", replace: "다른 글" }] })).toBe(TEXT);
  });

  test("짧은 답은 부르지 않고, 읽을 수 없는 답이면 그대로 둔다", async () => {
    const generate = reply({});
    expect(await matchAskedShape({ text: "네, 고쳤습니다.", message: "번호 다시", generate })).toBe("네, 고쳤습니다.");
    expect(generate).not.toHaveBeenCalled();
    expect(await matchAskedShape({ text: TEXT, message: "번호 다시", generate: async () => ({ text: "모르겠음" }) })).toBe(TEXT);
  });
});
