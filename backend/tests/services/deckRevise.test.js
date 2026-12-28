/**
 * 이 대화에서 만든 발표 초안 고치기(deck/revise.js): 바꿀 쪽만 받고, 나머지 쪽은 글자와 그림까지 그대로 둔다.
 */
jest.mock("../../src/services/aiProvider.js", () => require("../helpers/fakeProvider.js").mockAiProviderModule());
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeDeckDraftSkill } from "../../src/services/aiDrafts/skills/deck/index.js";
import { priorSourcesOf, sourcesIn } from "../../src/alter/core/priorSources.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const PRIOR = {
  kind: "deck", mode: "layout", title: "텃밭 상자 가꾸기", dress: "apricot",
  look: { bg: "#ffffff", ink: "#14241c", deep: "#173f2e", on: "#ffffff", soft: "#e7f0ea", accent: "#f0b429" },
  pages: [
    { title: "텃밭 상자 가꾸기", layout: "cover", sub: "4학년" },
    { title: "무엇이 필요할까?", layout: "ask", sub: "짝과 말해 봅시다", picture: "111", find: "텃밭 흙" },
    { title: "준비물 값", layout: "table", rows: [["항목", "값"], ["흙", "9,000원"], ["모종", "14,000원"], ["모두", "23,000원"]] },
    { title: "모두 얼마?", layout: "big", num: "23,000원", sub: "흙과 모종" },
    { title: "정리", layout: "end", items: [{ h: "날마다 물 주기" }] },
  ],
  pictures: [{ id: "111", by: "someone", page: "https://pixabay.com/p/111" }],
};
let searched = 0;
const pickPictures = async (wanted) => (searched += 1) && wanted.map(({ find }) => (find ? { id: "222", user: "other", page: "https://pixabay.com/p/222", width: 1, height: 1 } : null));
const run = (answer, message = "모종을 16,000원으로 바꿔 줘") => {
  fakeProvider.reply(JSON.stringify({ title: "", look: "", set: [], add: [], remove: [], check: [], ...answer }));
  return executeDeckDraftSkill(
    { academyId: "test", user: { _id: "u1", userId: "teacher01" }, academy: academy(), season: null, school: null, context: { deckLook: "auto", priorDeck: PRIOR }, message },
    { picturesEnabled: () => true, schoolNames: async () => new Set(), pickPictures }
  );
};
beforeEach(() => { fakeProvider.reset(); searched = 0; });

test("값을 바꾸면 그 쪽만 바뀌고 나머지 쪽·그림·스타일은 그대로다", async () => {
  const out = await run({
    set: [
      { n: 3, page: { layout: "table", title: "준비물 값", rows: [["항목", "값"], ["흙", "9,000원"], ["모종", "16,000원"], ["모두", "25,000원"]] } },
      { n: 4, page: { layout: "big", title: "모두 얼마?", num: "25,000원", sub: "흙과 모종" } },
    ],
  });
  expect(out.draft.pages.filter((_, at) => ![2, 3].includes(at))).toEqual([PRIOR.pages[0], PRIOR.pages[1], PRIOR.pages[4]]);
  expect(out.draft.pages[3].num).toBe("25,000원");
  expect(out.draft).toMatchObject({ kind: "deck", title: PRIOR.title, dress: "apricot", look: PRIOR.look, pictures: PRIOR.pictures });
  expect(out.text).toBe("「텃밭 상자 가꾸기」 발표를 고쳤습니다(모두 5쪽). 고친 쪽: 3·4쪽. 나머지 쪽은 그대로입니다.");
  expect(searched).toBe(0);
});

test("새 쪽을 넣고 빼면 앞 쪽 번호로 자리를 찾는다", async () => {
  const out = await run({ add: [{ after: 5, page: { layout: "table", title: "키 재기", rows: [["날", "키"], ["첫날", "(선생님이 채움)"]] } }], remove: [2] }, "끝에 키 재기 표를 넣고 물음 쪽은 빼 줘");
  expect(out.draft.pages.map(({ title }) => title)).toEqual(["텃밭 상자 가꾸기", "준비물 값", "모두 얼마?", "정리", "키 재기"]);
  expect(out.text).toContain("새로 넣은 쪽: 5쪽. 뺀 쪽: 앞 발표의 2쪽.");
});

test("고친 쪽은 그림 낱말이 같으면 앞 그림을, 다르면 새 그림을 쓴다. 글이 같게 온 쪽은 고친 쪽으로 세지 않는다", async () => {
  const kept = await run({ set: [{ n: 2, page: { layout: "ask", title: "무엇부터 할까?", sub: "짝과 말해 봅시다" } }, { n: 5, page: { layout: "end", title: "정리", items: [{ h: "날마다 물 주기" }] } }] });
  expect(kept.draft.pages[1]).toMatchObject({ title: "무엇부터 할까?", picture: "111" });
  expect(kept.text).toContain("고친 쪽: 2쪽.");
  const other = await run({ set: [{ n: 2, page: { layout: "ask", title: "무엇이 필요할까?", sub: "짝과 말해 봅시다", picture: "물뿌리개" } }] });
  expect(other.draft.pages[1]).toMatchObject({ picture: "222", find: "물뿌리개" });
});

test("다른 발표를 새로 쓴 답이면 그대로 새 발표다. 모델은 앞 발표를 본다", async () => {
  const out = await run({ title: "별자리", pages: [{ layout: "cover", title: "별자리" }, { layout: "end", title: "정리", items: ["북두칠성"] }] }, "별자리 발표도 새로 만들어 줘");
  expect(out.text).toBe("「별자리」 발표 2쪽을 만들었습니다.");
  expect(JSON.stringify(fakeProvider.calls[0])).toContain("앞에서 만든 발표 (「텃밭 상자 가꾸기」, 5쪽)");
});

test("대화의 초안에서 종류마다 마지막 것을 찾는다. 열린 것을 고친 할 일은 뺀다", () => {
  const sheet = { kind: "sheet", fresh: true, title: "장부", ops: [{ op: "sheet" }] };
  expect(sourcesIn({ ...PRIOR, earlier: [sheet] })).toEqual({ deck: PRIOR, sheet });
  expect(sourcesIn({ ...PRIOR, edits: { ops: [] } })).toEqual({});
  expect(sourcesIn(null)).toEqual({});
  expect(priorSourcesOf({ priorSources: { deck: PRIOR } }).deck).toBe(PRIOR);
});

test("정한 쪽 수와 다르면 한 번 다시 받고, 다시 받은 것이 맞을 때만 쓴다", async () => {
  const page = { layout: "end", title: "더 알아보기", items: [{ h: "씨앗" }] };
  const body = (answer) => JSON.stringify({ title: "", look: "", set: [], add: [], remove: [], check: [], ...answer });
  fakeProvider.reply(body({ add: [{ after: 5, page }] }));
  fakeProvider.reply(body({ remove: [2] }));
  const execute = (message) => executeDeckDraftSkill(
    { academyId: "test", user: { _id: "u1", userId: "teacher01" }, academy: academy(), season: null, school: null, context: { deckLook: "auto", priorDeck: PRIOR }, message },
    { picturesEnabled: () => true, schoolNames: async () => new Set(), pickPictures }
  );
  expect((await execute("네 장으로 맞춰 줘")).draft.pages).toHaveLength(4);
  fakeProvider.reset();
  fakeProvider.reply(body({ add: [{ after: 5, page }] }));
  fakeProvider.reply(body({ add: [{ after: 0, page }] }));
  expect((await execute("네 장으로 맞춰 줘")).draft.pages[5].title).toBe("더 알아보기");
});
