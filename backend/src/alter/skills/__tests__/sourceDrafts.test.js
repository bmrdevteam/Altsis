import useSkill from "../../tools/defs/useSkill.tool.js";
import { registerDispatchExecutor, resetDispatchState, missingContext } from "../dispatch.js";
import { getCapability } from "../catalog.js";
import { ownShare, ownWords, siteNotApp, sourceDraftDone, sourceDraftTurn, sourceNote } from "../sourceDrafts.js";
import { actorFromAlterCtx } from "../../policy/skillGate.js";

const SOURCES = [
  ["deck-draft", "deckOpen", "발표", { deckLook: "auto" }],
  ["sheet-draft", "sheetOpen", "시트", { sheetLook: "auto" }],
  ["site-draft", "siteOpen", "홈페이지"],
];

describe("발표·시트·홈페이지 초안의 바탕", () => {
  test.each(SOURCES)("%s는 화면이 열려 있지 않아도 만든다", (skillId, _open, _name, looks = {}) => {
    expect(missingContext(getCapability(skillId), { pageType: "general" })).toBe("");
    const turn = sourceDraftTurn({ skillId }, { pageType: "general" }, "앞 이야기");
    expect(turn.stop).toBeUndefined();
    expect(turn.page).toEqual({ pageType: "general", ...looks });
    expect(turn.open).toBe(false);
    expect(sourceDraftDone(turn, { text: "만들었습니다.", draft: {} }).note).toContain("보드를 고르면");
  });

  test.each(SOURCES)("%s: 열린 것이 없는데 고치라면 새로 만들지 않고 까닭을 준다", (skillId, open, name) => {
    expect(sourceDraftTurn({ skillId, basis: "open" }, { pageType: "general" }).stop).toContain(`고칠 ${name} 화면이 열려 있지 않아`);
    expect(sourceDraftTurn({ skillId, basis: "open" }, { [open]: true })).toMatchObject({ page: { [open]: true }, open: true });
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

  test("이 대화에서 만든 초안이 있으면 스킬에 넘겨 고치게 하고, 고칠 수 있다고 알린다", () => {
    const priorSources = { deck: { kind: "deck", title: "텃밭", pages: [{ title: "표지" }] }, sheet: { kind: "sheet", title: "장부", ops: [{ op: "sheet", name: "4월" }] } };
    expect(sourceDraftTurn({ skillId: "deck-draft", basis: "open" }, { priorSources }, "앞 이야기").page).toMatchObject({ priorDeck: priorSources.deck, sourceText: "[앞 대화]\n앞 이야기" });
    const sheet = sourceDraftTurn({ skillId: "sheet-draft" }, { priorSources }, "앞 이야기").page;
    expect(sheet.priorDeck).toBeUndefined();
    expect(sheet.sourceText).toContain('앞서 만든 시트 「장부」]\n[{"op":"sheet","name":"4월"}]');
    expect(sourceDraftTurn({ skillId: "deck-draft" }, { priorSources, deckOpen: true }).page.priorDeck).toBeUndefined();
    expect(sourceNote("마지막 쪽을 빼 줘", { priorSources })).toContain("발표 「텃밭」(deck-draft), 시트 「장부」(sheet-draft)");
  });

  test("이 셋이 아닌 스킬에는 손대지 않는다", () => {
    expect(sourceDraftTurn({ skillId: "form-draft", basis: "open" }, {})).toBeNull();
    expect(sourceDraftDone(null, { text: "양식", draft: {} }, { alone: true, language: "ko" })).toEqual({ note: "" });
  });
});

describe("초안이 나온 뒤", () => {
  const done = (skillId, draft, said, page = {}) => sourceDraftDone(sourceDraftTurn({ skillId }, page), { text: "만들었습니다.", draft }, said);

  test("모델에는 초안에 실제로 담긴 것만 준다", () => {
    expect(done("deck-draft", { pages: [{ title: "식물의 광합성" }, { title: "정리" }] }).note).toContain("1쪽 식물의 광합성, 2쪽 정리.");
    expect(done("sheet-draft", { ops: [{ op: "sheet", name: "표" }, { op: "set", rows: [["모둠", "평균"], ["1모둠", null]] }] }).note).toContain("담긴 것: 모둠, 평균.");
    expect(done("site-draft", { site: { blocks: [{ kind: "hero", title: "과학 축제" }, { kind: "steps" }] } }).note).toContain("담긴 것: 과학 축제.");
  });

  test("일이 이 초안뿐인 한국어 말이면 그대로 끝낼 답을 준다", () => {
    expect(done("deck-draft", {}, { alone: true, language: "ko" }).endWith).toBe("만들었습니다. 넣을 보드를 골라 주세요.");
    expect(done("sheet-draft", {}, { alone: true, language: "ko", message: "남은 돈은 답에도 적어 줘" }).endWith).toBeUndefined();
    expect(done("deck-draft", {}, { alone: true, language: "ko" }, { deckOpen: true })).toEqual({ note: "", endWith: "만들었습니다." });
    expect(done("deck-draft", {}, { alone: false, language: "ko" }).endWith).toBeUndefined();
    expect(done("deck-draft", {}, { alone: true, language: "en" }).endWith).toBeUndefined();
    expect(done("deck-draft", null, { alone: true, language: "ko" })).toEqual({ note: "" });
  });
});

describe("이름으로 부른 결과물", () => {
  test("그 결과물의 스킬을 턴 안내로 알린다", () => {
    expect(sourceNote("식물의 광합성을 소개하는 홈페이지도 만들어 줘")).toContain("홈페이지=site-draft.");
    expect(sourceNote("이 시트로 발표 만들어 줘")).toContain("발표=deck-draft, 시트=sheet-draft.");
    expect(sourceNote("뱀 게임 만들어 줘")).toBe("");
  });

  test("홈페이지를 말했을 때만 웹 앱을 돌려보낼 말이 있다", () => {
    expect(siteNotApp("축제 홈페이지 만들어 줘")).toContain("site-draft");
    expect(siteNotApp("뱀 게임 만들어 줘")).toBe("");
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
    turnLanguage: "ko",
  };
  afterEach(resetDispatchState);

  test("초안과 함께 새 글에 채운다는 사실을 준다", async () => {
    const seen = [];
    registerDispatchExecutor("deck-draft", async (args) => {
      seen.push(args);
      return { text: "「광합성」 발표 5쪽을 만들었습니다.", draft: { kind: "deck", title: "광합성", pages: [] } };
    });
    const out = await useSkill.handler(ctx, { skillId: "deck-draft", request: "광합성 발표 5쪽 만들어 줘", material: "" });
    expect(seen[0].message).toBe("광합성 발표 5쪽 만들어 줘");
    expect(out.draft).toMatchObject({ kind: "deck", title: "광합성" });
    expect(out.summary).toMatch(/^「광합성」 발표 5쪽을 만들었습니다\. 카드에서 보드를 고르면/);
    expect(out.endWith).toBeUndefined();
    const alone = await useSkill.handler(ctx, { skillId: "deck-draft", request: "광합성 발표 5쪽 만들어 줘", material: "", alone: true });
    expect(alone.endWith).toBe("「광합성」 발표 5쪽을 만들었습니다. 넣을 보드를 골라 주세요.");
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

describe("한 말에 결과물이 둘", () => {
  test("다른 결과물의 이름도 있으면 스킬에 제 몫만 만들라고 준다", () => {
    const both = "물의 순환 발표를 만들고, 관찰 기록표도 시트로 만들어 줘";
    expect(ownShare("sheet-draft", both)).toContain("지금 만들 것은 시트입니다. 이 말에 발표도");
    expect(ownShare("deck-draft", both)).toContain("지금 만들 것은 발표입니다. 이 말에 시트도");
    expect(ownShare("sheet-draft", "관찰 기록표를 시트로 만들어 줘")).toBe("");
    expect(ownShare("form-draft", both)).toBe("");
  });

  test("쪽이 여럿인 시트는 쪽 제목을 담긴 것으로 준다", () => {
    const page = (title) => ({ op: "page", page: { name: title, title, columns: [{ label: "모둠" }] } });
    const note = (ops) => sourceDraftDone(sourceDraftTurn({ skillId: "sheet-draft" }, {}), { text: "만들었습니다.", draft: { ops } }).note;
    expect(note([page("관찰 기록"), page("모둠 역할")])).toContain("담긴 것: 관찰 기록, 모둠 역할.");
    expect(note([page("관찰 기록")])).toContain("담긴 것: 모둠.");
  });
});

test("시트의 맨 아래 줄도 담긴 것으로 알린다", () => {
  const ops = [{ op: "page", page: { title: "기록", columns: [{ label: "이름" }, { label: "1주" }], total: ["반 평균", "=AVERAGE(C$6:C$9)"] } }];
  expect(sourceDraftDone(sourceDraftTurn({ skillId: "sheet-draft" }, {}), { text: "만들었습니다.", draft: { ops } }).note).toContain("담긴 것: 이름, 1주, 맨 아래 「반 평균」 줄.");
  ops[0].page.total2 = ["평균", "=AVERAGE(C$6:C$9)"];
  expect(sourceDraftDone(sourceDraftTurn({ skillId: "sheet-draft" }, {}), { text: "만들었습니다.", draft: { ops } }).note).toContain("맨 아래 「반 평균」·「평균」 줄.");
});

test("스킬에 사용자가 보낸 말 그대로도 준다(ch-17c)", () => {
  expect(ownWords("deck-draft", "메모야. 달은 스스로 빛난다", "달 발표 만들기")).toBe("[사용자가 보낸 말 그대로]\n메모야. 달은 스스로 빛난다");
  expect(ownWords("deck-draft", "달 발표", "달 발표 만들기")).toBe("");
  expect(ownWords("evaluation-draft", "세특 써 줘", "평가 글")).toBe("");
});
