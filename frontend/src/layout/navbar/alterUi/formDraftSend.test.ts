import { formDraftSendBlock } from "./formDraftSend";

describe("form draft send", () => {
  test("a calendar message is sent instead of blocked on the client", () => {
    expect(
      formDraftSendBlock({
        pageType: "calendar",
        hasText: true,
      })
    ).toBeNull();
  });

  test("a new draft from the form list is sent and saved as a new form (#733)", () => {
    expect(
      formDraftSendBlock({
        pageType: "form-editor",
        hasEditorApply: false,
        hasText: true,
      })
    ).toBeNull();
  });

  test("a new draft from the form list still needs some input", () => {
    expect(
      formDraftSendBlock({ pageType: "form-editor", hasEditorApply: false })
    ).toBe("초안에 쓸 정보를 입력하거나 파일을 첨부해 주세요.");
  });

  test("refine without an open form asks to open one", () => {
    expect(
      formDraftSendBlock({
        pageType: "form-editor",
        hasEditorApply: false,
        writeMode: "refine",
        hasText: true,
      })
    ).toMatch(/다듬을 양식을 먼저 열어/);
  });

  test("refine with nothing written asks where to change instead of sending a vague request (#808)", () => {
    expect(
      formDraftSendBlock({
        pageType: "form-editor",
        hasEditorApply: true,
        writeMode: "refine",
        hasBlocks: true,
      })
    ).toMatch(/어느 부분을 어떻게 고칠지/);
  });
});
