import { isPriorFormEdit, priorFormEditContext, priorFormNote } from "../lib/priorFormDraft.js";
import { applyFormOps, wholeDraftFromBase } from "../../../services/formDraftApply.js";
import findMyForm from "../defs/findMyForm.tool.js";

const prior = {
  title: "[Muse 시험] 방과후 신청 확인서 1933",
  formType: "print",
  blocks: [
    { id: "t1", type: "paragraph", data: { text: "방과후 신청 확인서" } },
    {
      id: "tb",
      type: "table",
      data: {
        columns: [1, 1],
        table: [
          [
            { id: "c1", type: "paragraph", data: { text: "성명" } },
            { id: "c2", type: "input", data: { text: "" } },
          ],
          [
            { id: "c3", type: "paragraph", data: { text: "신청 프로그램" } },
            { id: "c4", type: "input", data: { text: "" } },
          ],
        ],
      },
    },
  ],
};
const page = { pageType: "document", priorFormDraft: prior };

describe("같은 대화의 양식 초안을 채팅에서 고치기(#804)", () => {
  test("방금 초안을 고치라는 말만 앞 초안 고치기로 본다", () => {
    expect(isPriorFormEdit("방금 초안에서 '신청 프로그램' 항목 이름만 '신청 프로그램명'으로 바꿔 주세요", page)).toBe(true);
    expect(isPriorFormEdit("'[Muse 시험] 방과후 신청 확인서 1933' 양식에서 신청 프로그램 이름만 바꾼 수정 초안", page)).toBe(true);
    expect(isPriorFormEdit("출석부 양식을 새로 만들어 줘", page)).toBe(false);
    expect(isPriorFormEdit("방금 초안 어땠어?", page)).toBe(false);
    // 양식 편집 화면에서는 화면 양식을 고친다.
    expect(isPriorFormEdit("방금 초안에서 성명 칸 빼 줘", { ...page, pageType: "form-editor" })).toBe(false);
    expect(isPriorFormEdit("방금 초안에서 성명 칸 빼 줘", { pageType: "document" })).toBe(false);
  });

  test("턴 앞 사실과 스킬 문맥은 앞 초안을 지금 양식으로 둔 부분 수정이다", () => {
    const msg = "방금 초안에서 신청 프로그램 이름만 바꿔 줘";
    expect(priorFormNote(msg, page)).toMatch(/use_skill form-draft/);
    const next = priorFormEditContext(page, msg);
    expect(next).toMatchObject({ writeMode: "refine", formType: "print", currentTitle: prior.title, wholeDraftFromBase: true });
    expect(next.currentBlocks).toBe(prior.blocks);
  });

  test("고친 곳을 앞 초안에 적용해 블록 전체의 새 초안을 만들고, 원본은 그대로 둔다", () => {
    const draft = {
      kind: "form",
      writeMode: "refine",
      formType: "print",
      title: prior.title,
      ops: [{ op: "updateCell", blockId: "tb", row: 1, col: 0, patch: { data: { text: "신청 프로그램명" } } }],
    };
    const out = wholeDraftFromBase(prior, draft);
    expect(out.text).toMatch(/1곳을 고친 새 초안/);
    expect(out.draft).toMatchObject({ kind: "form", writeMode: "create", formType: "print", title: prior.title });
    expect(out.draft.blocks[1].data.table[1][0].data.text).toBe("신청 프로그램명");
    expect(out.draft.blocks[1].data.table[0][0].data.text).toBe("성명");
    expect(prior.blocks[1].data.table[1][0].data.text).toBe("신청 프로그램");
  });

  test("맞는 블록이 없으면 새 초안을 만들지 않는다", () => {
    const out = wholeDraftFromBase(prior, { writeMode: "refine", ops: [{ op: "removeBlock", blockId: "없음" }] });
    expect(out.draft).toBeNull();
    expect(applyFormOps(prior, { ops: [{ op: "addRow", blockId: "tb" }] }).blocks[1].data.table).toHaveLength(3);
  });

  test("보드에 없는 이름이 저장한 관리자 양식이면 양식 화면 바로가기를 준다", async () => {
    const ctx = {
      academyId: "a",
      school: { _id: "s" },
      user: { _id: "u1", auth: "admin" },
      userMessage: "방금 저장한 '[Muse 시험] 방과후 신청 확인서 1933' 양식을 다시 찾아 열어 주세요",
      turnFacts: {},
      deps: {
        loadAccessibleAltBoardFormsContext: async () => ({ boards: [], forms: [], schoolRole: "teacher" }),
        findAdminForms: async () => [{ _id: "fm1", title: prior.title, type: "print" }],
      },
    };
    const out = await findMyForm.handler(ctx, { query: prior.title });
    expect(out.error).toBe("ADMIN_FORM");
    expect(out.links).toEqual([{ kind: "page", title: prior.title, path: "/admin/forms/fm1", continues: true }]);
  });
});
