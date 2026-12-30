import { asksOnlyToAttach, earlierFiles, isFilesOnlyTurn, planFormFileAttach, putFormFiles, requestFiles } from "./formFileAttach";

const receipt = { kind: "image" as const, name: "영수증.jpg", key: "a/alter/s/1.jpg", mimeType: "image/jpeg" };
const guide = { kind: "text" as const, name: "출장 안내.pdf", key: "a/alter/s/2.pdf" };

describe("응답 초안과 함께 첨부를 파일 칸에 넣기", () => {
  test("사진은 파일 칸 하나에 넣고, 읽으려고 붙인 문서는 첨부하라고 할 때만 넣는다", () => {
    const fields = [{ fieldId: "f1", label: "증빙", type: "file", permission: "respondent" }];
    const plan = planFormFileAttach({ fields, attachments: [receipt, guide], userText: "출장비 청구 써 줘" });
    expect(plan).toEqual({ attach: [receipt], fieldId: "f1", fieldLabel: "증빙" });
    const asked = planFormFileAttach({ fields, attachments: [receipt, guide], userText: "영수증이랑 안내문도 첨부해서 청구 써 줘" });
    expect(asked.attach).toEqual([receipt, guide]);
  });

  test("파일 칸이 없거나 이미 같은 파일이 있으면 넣지 않는다", () => {
    expect(planFormFileAttach({ fields: [{ fieldId: "t", type: "text" }], attachments: [receipt] }).attach).toEqual([]);
    const fields = [{ fieldId: "f1", label: "파일", type: "file", currentValue: [{ originalName: "영수증.jpg" }] }];
    expect(planFormFileAttach({ fields, attachments: [receipt] }).attach).toEqual([]);
  });

  test("파일 칸이 여럿이면 이름이 맞는 칸 하나를 고르고, 못 고르면 칸 이름을 알린다", () => {
    const two = [
      { fieldId: "f1", label: "영수증", type: "file" },
      { fieldId: "f2", label: "기타 서류", type: "file" },
    ];
    expect(planFormFileAttach({ fields: two, attachments: [receipt] })).toMatchObject({ fieldId: "f1" });
    const unclear = [
      { fieldId: "f1", label: "첨부 1", type: "file" },
      { fieldId: "f2", label: "첨부 2", type: "file" },
    ];
    const plan = planFormFileAttach({ fields: unclear, attachments: [receipt] });
    expect(plan.attach).toEqual([]);
    expect((plan as { note?: string }).note).toContain("「첨부 1」, 「첨부 2」");
  });

  test("응답자가 올릴 수 없는 칸과 서버에 올라가지 않은 첨부는 건너뛴다(#867)", () => {
    const ownerOnly = [{ fieldId: "f1", label: "영수증", type: "file", permission: "owner" }];
    expect(planFormFileAttach({ fields: ownerOnly, attachments: [receipt] })).toEqual({ attach: [] });
    const fields = [{ fieldId: "f1", label: "영수증", type: "file" }];
    const notUploaded = { kind: "image" as const, name: "영수증.jpg" };
    expect(planFormFileAttach({ fields, attachments: [notUploaded] })).toEqual({ attach: [] });
  });
});

describe("넣기만 해 달라는 말", () => {
  const labels = ["첨부 파일"];
  test.each([
    "첨부한 사진을 첨부 파일에 넣어주세요", "이 사진 넣어 줘", "사진 첨부해줘", "영수증 파일 칸에 올려 주세요.", "첨부파일로 추가해 주세요!",
    "Please attach this photo", "add the attached image to the attachments",
  ])("%s → AI 없이 넣는다", (text) => expect(asksOnlyToAttach(text, labels)).toBe(true));

  test.each([
    "", "이 영수증으로 출장 결재 채워 줘", "사진 넣고 제목도 써 줘", "사진 내용을 넣어 줘", "사진에서 금액을 읽어 넣어 줘", "사진을 기안문에 넣어 줘",
    "사진 넣지 마세요", "첨부한 사진 봐 줘", "첨부 파일", "사진 1장만 넣어 줘", "Describe this photo", "attached photo",
  ])("%s → AI가 읽는다", (text) => expect(asksOnlyToAttach(text, labels)).toBe(false));

  test("파일 칸의 이름을 말하면 그 칸이다", () => {
    const fields = [{ fieldId: "f1", label: "활동 모습", type: "file" }, { fieldId: "f2", label: "동의서", type: "file" }];
    expect(asksOnlyToAttach("동의서에 넣어 줘", ["활동 모습", "동의서"])).toBe(true);
    expect(planFormFileAttach({ fields, attachments: [guide], userText: "동의서에 넣어 줘", only: true })).toMatchObject({ attach: [guide], fieldId: "f2" });
  });
});

describe("초안 없이 파일만 넣기", () => {
  const place = { api: "/api/ai", season: "s1" };
  const fields = [{ fieldId: "doc", label: "기안문", type: "docResponse" }, { fieldId: "f1", label: "첨부 파일", type: "file" }];
  const page = (formId = "form1", applied = 1) => ({
    getFormResponse: () => ({ formId, formTitle: "", fields, responses: {} }),
    applyFormResponseDraft: jest.fn(() => ({ applied, skipped: 0 })),
  });
  const ask = { formId: "form1", userText: "이 사진 넣어 줘", attachments: [receipt], only: true };
  const answer = (ok: boolean, body: object) => {
    global.fetch = jest.fn(async () => ({ ok, json: async () => body })) as unknown as typeof fetch;
  };

  test("파일 칸이 있는 응답 화면에서만 AI를 건너뛴다", () => {
    expect(isFilesOnlyTurn(page(), ask.userText, [receipt])).toBe(true);
    expect(isFilesOnlyTurn(page(), ask.userText, [])).toBe(false);
    expect(isFilesOnlyTurn(null, ask.userText, [receipt])).toBe(false);
    expect(isFilesOnlyTurn({ ...page(), getFormResponse: () => ({ formId: "form1", formTitle: "", fields: fields.slice(0, 1), responses: {} }) }, ask.userText, [receipt])).toBe(false);
  });

  test("다른 칸은 그대로 두고 파일 칸에 덧붙인다", async () => {
    answer(true, { key: "copy", originalName: "영수증.jpg" });
    const open = page();
    const { put, notes } = await putFormFiles(open, ask, place);
    expect(put).toBe(1);
    expect(notes).toEqual([{ kind: "attachPut", params: { n: 1, field: "첨부 파일" } }]);
    expect(open.applyFormResponseDraft).toHaveBeenCalledWith({ byField: {}, fillEmptyOnly: true, files: { f1: [{ key: "copy", originalName: "영수증.jpg" }] } });
  });

  test("넣지 못하면 넣었다고 하지 않는다", async () => {
    answer(false, { message: "찾지 못했습니다" });
    await expect(putFormFiles(page(), ask, place)).resolves.toMatchObject({ put: 0, notes: [{ kind: "attachFailedReason" }] });
    answer(true, { key: "copy" });
    await expect(putFormFiles(page("form1", 0), ask, place)).resolves.toMatchObject({ put: 0, notes: [{ kind: "attachFailed" }] });
    const other = page("form2");
    await expect(putFormFiles(other, ask, place)).resolves.toMatchObject({ put: 0, notes: [{ kind: "attachFailed" }] });
    expect(other.applyFormResponseDraft).not.toHaveBeenCalled();
  });
});

describe("앞에서 올린 파일", () => {
  const user = (content: string, attachments?: typeof guide[]) => ({ role: "user", content, attachments });
  const said = (draft?: object) => ({ role: "assistant", content: "네", draft });

  test.each(["첨부는 안들어 갔어요", "첨부가 안 들어갔어요", "근데 파일이 빠졌어요", "첨부 파일이 아직 안 올라갔네요", "The attachment is missing", "the file wasn't attached"])(
    "%s → 넣어 달라는 말이다", (text) => expect(asksOnlyToAttach(text, ["첨부 파일"])).toBe(true));
  test.each(["첨부는 안 넣어도 돼요", "제목도 안 들어갔어요", "안 들어갔어요", "첨부는 안 들어갔고 제목도 바꿔 줘", "첨부 파일이 뭐예요?", "첨부 파일은 없어요"])(
    "%s → AI가 읽는다", (text) => expect(asksOnlyToAttach(text, ["첨부 파일"])).toBe(false));

  test("마지막으로 올린 파일을 찾고, 칸에 이미 있으면 넣지 않는다", () => {
    const files = earlierFiles([user("기안 써 줘", [guide]), said({}), user("첨부는 안들어 갔어요")]);
    expect(files).toEqual([guide]);
    const page = (currentValue?: unknown) => ({ getFormResponse: () => ({ formId: "f", formTitle: "", fields: [{ fieldId: "f1", label: "첨부 파일", type: "file", currentValue }], responses: {} }), applyFormResponseDraft: jest.fn() });
    expect(isFilesOnlyTurn(page(), "첨부는 안들어 갔어요", files, true)).toBe(true);
    expect(isFilesOnlyTurn(page([{ originalName: guide.name }]), "첨부는 안들어 갔어요", files, true)).toBe(false);
  });

  test("되묻기에 답해 나온 초안도 처음에 올린 파일을 쓴다", () => {
    const rows = [user("이 내용으로 기안을 작성하고 첨부해 줘", [guide]), said(), user("그대로 해 줘"), said({})];
    const asked = requestFiles(rows, 3);
    expect(planFormFileAttach({ fields: [{ fieldId: "f1", label: "첨부 파일", type: "file" }], ...asked }).attach).toEqual([guide]);
  });

  test("앞 초안이 이미 있으면 첨부를 다시 말했을 때만 쓴다", () => {
    const rows = (text: string) => [user("기안을 쓰고 첨부해 줘", [guide]), said({}), user(text), said({})];
    expect(requestFiles(rows("제목만 바꿔 줘"), 3).attachments).toEqual([]);
    expect(requestFiles(rows("제목을 바꾸고 첨부도 넣어 줘"), 3).attachments).toEqual([guide]);
  });
});
