import useSkill from "../../tools/defs/useSkill.tool.js";
import { registerDispatchExecutor, resetDispatchState, missingContext } from "../dispatch.js";
import { getCapability } from "../catalog.js";
import { sourceDraftTurn } from "../sourceDrafts.js";
import { actorFromAlterCtx } from "../../policy/skillGate.js";

const SOURCES = [
  ["deck-draft", "deckOpen", "발표"],
  ["sheet-draft", "sheetOpen", "시트"],
  ["site-draft", "siteOpen", "홈페이지"],
];

describe("발표·시트·홈페이지 초안의 바탕", () => {
  test.each(SOURCES)("%s는 화면이 열려 있지 않아도 만든다", (skillId) => {
    expect(missingContext(getCapability(skillId), { pageType: "general" })).toBe("");
    const turn = sourceDraftTurn({ skillId }, { pageType: "general" }, "앞 이야기");
    expect(turn.stop).toBeUndefined();
    expect(turn.page).toEqual({ pageType: "general" });
    expect(turn.note).toContain("보드를 고르면");
  });

  test.each(SOURCES)("%s: 열린 것이 없는데 고치라면 새로 만들지 않고 까닭을 준다", (skillId, open, name) => {
    expect(sourceDraftTurn({ skillId, basis: "open" }, { pageType: "general" }).stop).toContain(`고칠 ${name} 화면이 열려 있지 않아`);
    expect(sourceDraftTurn({ skillId, basis: "open" }, { [open]: true })).toEqual({ page: { [open]: true }, note: "" });
  });

  test("양식 칸을 쓰는 중이면 그 칸의 초안은 스킬로 안내하고, 다른 종류는 새 글로 만든다", () => {
    const page = { pageType: "form-response", deckOpen: false, sourceField: "deck-draft" };
    expect(sourceDraftTurn({ skillId: "deck-draft" }, page).stop).toContain("스킬에서 「발표」를 고른 뒤");
    expect(sourceDraftTurn({ skillId: "site-draft" }, page).stop).toBeUndefined();
  });

  test("앞 대화로 만들라고 할 때만 앞 대화를 자료로 싣는다", () => {
    expect(sourceDraftTurn({ skillId: "deck-draft", basis: "talk" }, { sourceText: "붙인 글" }, "빛은 잎에서 쓰인다").page.sourceText).toBe(
      "붙인 글\n\n[앞 대화]\n빛은 잎에서 쓰인다"
    );
    expect(sourceDraftTurn({ skillId: "deck-draft", basis: "new" }, {}, "빛은 잎에서 쓰인다").page.sourceText).toBeUndefined();
  });

  test("이 셋이 아닌 스킬에는 손대지 않는다", () => {
    expect(sourceDraftTurn({ skillId: "form-draft", basis: "open" }, {})).toBeNull();
  });
});

describe("에이전트가 어느 화면에서든 발표를 만든다", () => {
  const ctx = {
    academyId: "ac",
    user: { _id: "teacher-1" },
    skillGate: { actor: actorFromAlterCtx({ user: { _id: "teacher-1", auth: "member" }, registration: { role: "teacher" } }) },
    userMessage: "광합성 발표 5쪽 만들어 줘",
    pageContext: { pageType: "general" },
    turnFacts: {},
  };
  afterEach(resetDispatchState);

  test("초안과 함께 새 글에 채운다는 사실을 준다", async () => {
    const seen = [];
    registerDispatchExecutor("deck-draft", async (args) => {
      seen.push(args);
      return { text: "「광합성」 발표 5쪽을 만들었습니다.", draft: { kind: "deck", title: "광합성", pages: [] } };
    });
    const out = await useSkill.handler(ctx, { skillId: "deck-draft", request: "광합성 발표 5쪽 만들어 줘", material: "" });
    expect(seen).toHaveLength(1);
    expect(out.draft).toMatchObject({ kind: "deck", title: "광합성" });
    expect(out.summary).toBe("「광합성」 발표 5쪽을 만들었습니다. 카드에서 보드를 고르면 그 보드의 새 글에 채워집니다. 저장은 사용자가 합니다.");
  });

  test("열린 것이 없는데 고치라면 실행기를 부르지 않는다", async () => {
    let ran = 0;
    registerDispatchExecutor("deck-draft", async () => {
      ran += 1;
      return { text: "x" };
    });
    const out = await useSkill.handler(ctx, { skillId: "deck-draft", request: "3쪽 제목 바꿔 줘", material: "", basis: "open" });
    expect(ran).toBe(0);
    expect(out.draft).toBeUndefined();
    expect(out.summary).toContain("열려 있지 않아");
  });
});
