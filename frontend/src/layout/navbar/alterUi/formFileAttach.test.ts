import { planFormFileAttach } from "./formFileAttach";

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
