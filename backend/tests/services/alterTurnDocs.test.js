/** 「문서」 단추로 문서 여러 편을 부탁한 턴(routes/alterTurnDocs.js). */
import { eachDocument } from "../../src/routes/alterTurnDocs.js";

const doc = (title, more) => ({ skill: "document-draft", text: `「${title}」 초안`, draft: { kind: "document", title, content: `# ${title}\n${title} 본문` }, tokenUsage: { totalTokens: 1 }, ...(more ? { more } : {}) });
const ARGS = { skill: "document-draft", message: "안내문과 역할표를 따로 두 편으로 써 줘. 4월 9일", context: { sourceText: "앞 자료" } };

test("한 편이면 한 번만 부르고 그대로 돌려준다", async () => {
  const one = doc("안내문");
  const seen = [];
  expect(await eachDocument(async (args) => (seen.push(args), one))(ARGS)).toBe(one);
  expect(seen).toEqual([ARGS]);
});

test("나머지도 이어서 쓰고 한 답에 묶는다. 교사의 말과 자료를 함께 준다", async () => {
  const seen = [];
  const out = await eachDocument(async (args) => {
    seen.push(args);
    return seen.length === 1 ? doc("안내문", ["역할표"]) : doc("역할표");
  })(ARGS);
  expect(seen[1].message).toBe("역할표 써 줘.");
  expect(seen[1].context.sourceText).toContain("4월 9일");
  expect(seen[1].context.sourceText).toContain("앞 자료");
  expect(out.draft.title).toBe("역할표");
  expect(out.draft.earlier.map((one) => one.title)).toEqual(["안내문"]);
  expect(out).toMatchObject({ text: "「안내문」 초안\n\n「역할표」 초안", tokenUsage: { totalTokens: 2 } });
  expect(out.more).toBeUndefined();
});

test("이어 쓰다 실패하면 쓴 것은 내고, 못 쓴 문서를 말한다", async () => {
  let calls = 0;
  const out = await eachDocument(async () => {
    calls += 1;
    if (calls > 1) throw new Error("down");
    return doc("안내문", ["역할표"]);
  })(ARGS);
  expect(out.draft.title).toBe("안내문");
  expect(out.text).toContain("「역할표」은(는) 이번에 쓰지 못했습니다");
});
