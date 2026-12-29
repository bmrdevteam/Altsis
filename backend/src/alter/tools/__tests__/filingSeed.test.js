import { loadFilingSeed } from "../lib/filingSeed.js";
import findMyForm from "../defs/findMyForm.tool.js";
import { toRuntimeTool } from "../registry.js";

// 화면 밖 신청서·기안 요청은 코드가 턴 앞에 낼 양식을 찾아 둔다(비용 줄이기 기준선 2026-12-18, filing-field-trip 8.97 Alt).
const finder = (result) => {
  const calls = [];
  return {
    calls,
    tool: {
      name: "find_my_form",
      execute: async (ctx, input) => {
        calls.push({ ctx, input });
        return result;
      },
    },
  };
};

const one = {
  summary: "낼 수 있는 양식 1개: 「교외 현장체험학습 신청서」(교무 결재)",
  forms: [{ form: "교외 현장체험학습 신청서", board: "교무 결재" }],
  links: [{ kind: "page", title: "교외 현장체험학습 신청서", path: "/boards/b1?form=f2&mode=respond#활동", continues: true }],
};

describe("loadFilingSeed", () => {
  test("화면 밖 신청서 쓰기는 찾은 양식·바로가기·노트를 준다", async () => {
    const f = finder(one);
    const ctx = { turnFacts: {}, pageContext: { pageType: "home" } };
    const seed = await loadFilingSeed({ ctx, message: "현장체험학습 신청서 좀 써 줘", tools: [f.tool] });
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].input.query).toBe("현장체험학습 신청서 좀 써 줘");
    expect(seed.mustSay[0].value).toBe("「교외 현장체험학습 신청서」");
    expect(seed.links).toHaveLength(1);
    expect(seed.links[0].path).toContain("mode=respond");
    expect(seed.note).toContain("find_my_form을 다시 부르지 말고");
  });

  test("신청서를 쓰는 말이 아니면 찾지 않는다", async () => {
    const f = finder(one);
    const seed = await loadFilingSeed({ ctx: { turnFacts: {} }, message: "현장체험학습 신청서 낸 학생 명단 알려 줘", tools: [f.tool] });
    expect(seed).toBeNull();
    expect(f.calls).toHaveLength(0);
  });

  test("응답 작성 화면에서는 화면이 일하므로 찾지 않는다", async () => {
    const f = finder(one);
    const ctx = { turnFacts: {}, pageContext: { pageType: "form-response" } };
    expect(await loadFilingSeed({ ctx, message: "현장체험학습 신청서 써 줘", tools: [f.tool] })).toBeNull();
    const activity = { turnFacts: {}, pageContext: { pageType: "activity", formId: "f2" } };
    expect(await loadFilingSeed({ ctx: activity, message: "현장체험학습 신청서 써 줘", tools: [f.tool] })).toBeNull();
    expect(f.calls).toHaveLength(0);
  });

  test("양식 찾기 도구가 없거나 오류면 아무것도 붙이지 않는다", async () => {
    expect(await loadFilingSeed({ ctx: { turnFacts: {} }, message: "현장체험학습 신청서 써 줘", tools: [] })).toBeNull();
    const f = finder({ error: "x" });
    expect(await loadFilingSeed({ ctx: { turnFacts: {} }, message: "현장체험학습 신청서 써 줘", tools: [f.tool] })).toBeNull();
  });

  test("맞는 양식이 없으면 말할 사실 없이 노트만 준다", async () => {
    const f = finder({ summary: "맞는 양식이 없습니다", forms: [], links: [] });
    const seed = await loadFilingSeed({ ctx: { turnFacts: {} }, message: "출장 보고서 기안 써 줘", tools: [f.tool] });
    expect(seed.mustSay).toEqual([]);
    expect(seed.links).toEqual([]);
    expect(seed.note).toContain("맞는 양식이 없습니다");
  });
});

test("턴 도구 모양(registry 실행 도구)의 find_my_form으로 실제로 찾는다", async () => {
  const board = { _id: "b1", name: "교무 결재", members: [], writers: [], creator: "u1" };
  const deps = {
    loadAccessibleAltBoardFormsContext: async () => ({
      boards: [board],
      forms: [{ _id: "f2", board: "b1", title: "교외 현장체험학습 신청서", kind: "form", fields: [] }],
      schoolRole: "teacher",
    }),
  };
  const ctx = { academyId: "a", school: { _id: "s" }, user: { _id: "u1", auth: "teacher" }, turnFacts: {}, pageContext: {} };
  const seed = await loadFilingSeed({ ctx, message: "현장체험학습 신청서 좀 써 줘", tools: [toRuntimeTool(findMyForm, deps)] });
  expect(seed.mustSay[0].value).toBe("「교외 현장체험학습 신청서」");
  expect(seed.links[0].path).toBe("/boards/b1?form=f2&mode=respond#활동");
  expect(ctx.turnFacts.formLookedUp).toBe(true);
});

describe("낼 양식이 없는 기안과 바깥에 보내는 공문은 기안의 꼴과 학교 규칙을 받는다", () => {
  const writer = { name: "write_document", execute: async () => ({}) };
  const none = { summary: "낼 수 있는 양식이 없습니다.", forms: [], links: [] };
  const ctxOf = (writingRules) => ({ turnFacts: {}, user: { _id: "u" }, deps: { writingRules: async () => writingRules } });

  test("양식이 없으면 꼴과 라이브러리 규칙을 싣고, 규칙은 데이터 칸에 둔다", async () => {
    const seed = await loadFilingSeed({ ctx: ctxOf({ title: "공문서 작성법", text: "제목은 명사로 끝낸다" }), message: "강사 초빙 계획 기안 써 줘. 붙임 목록까지.", tools: [finder(none).tool, writer] });
    expect(seed.note).toContain("「끝.」");
    expect(seed.note).not.toContain("명사로 끝낸다");
    expect(seed.data).toContain("명사로 끝낸다");
  });
  test("맞는 양식이 있으면 싣지 않는다", async () => {
    const seed = await loadFilingSeed({ ctx: ctxOf(null), message: "현장체험학습 신청서 좀 써 줘", tools: [finder(one).tool, writer] });
    expect(seed.note).not.toContain("「끝.」");
  });
  test("공문은 양식을 찾지 않고 꼴만 받는다. 공문을 묻는 말은 받지 않는다", async () => {
    const f = finder(one);
    const seed = await loadFilingSeed({ ctx: ctxOf(null), message: "청소년수련관에 보낼 협조 공문 써 줘", tools: [f.tool, writer] });
    expect(seed.note).toContain("그 기관의 장");
    expect(f.calls).toHaveLength(0);
    expect(await loadFilingSeed({ ctx: ctxOf(null), message: "공문은 어떻게 써야 해?", tools: [f.tool, writer] })).toBeNull();
  });
});
