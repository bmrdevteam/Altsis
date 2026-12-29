import { mapImportedResponse, ImportField } from "./importResponse";
import {
  RESPONSE_FILE_KIND,
  buildResponseFile,
  parseResponseFile,
  responseFileName,
} from "./responseFile";

const field = (
  _id: string,
  type: string,
  label: string,
  extra: Partial<ImportField> = {},
): ImportField =>
  ({ _id, type, label, permission: "respondent", ...extra }) as ImportField;

const fields = [
  field("f1", "shortText", "제목"),
  field("f2", "docResponse", "기안문", { content: "틀" }),
  field("f3", "approval", "결재"),
  field("f4", "file", "첨부"),
  field("f5", "longText", "평가", { permission: "owner" }),
  field("f6", "select", "구분", { options: ["연수", "출장"] }),
];
const data = {
  f1: "개인연수비",
  f2: "본문",
  f3: { steps: [{ approver: { userId: "boss" } }] },
  f4: [{ key: "a/posts/x.pdf" }],
  f5: "관리자 글",
  f6: "연수",
  _respondent: "me",
  _assessment: { score: 3 },
};

describe("buildResponseFile", () => {
  it("keeps only importable fields and their values", () => {
    const file = buildResponseFile({
      formTitle: "개인연수비 신청",
      fields,
      data,
    });
    expect(file.kind).toBe(RESPONSE_FILE_KIND);
    expect(file.fields.map((f) => f._id)).toEqual(["f1", "f2", "f6"]);
    expect(file.data).toEqual({ f1: "개인연수비", f2: "본문", f6: "연수" });
    expect(JSON.stringify(file)).not.toMatch(
      /boss|x\.pdf|관리자 글|_respondent|_assessment/,
    );
  });

  it("copes with a response that has no data", () => {
    expect(
      buildResponseFile({ formTitle: "빈 응답", fields, data: null }).data,
    ).toEqual({});
  });
});

describe("parseResponseFile", () => {
  const text = JSON.stringify(
    buildResponseFile({ formTitle: "개인연수비 신청", fields, data }),
  );

  it("reads back what was exported, and it fills another form by name and type", () => {
    const file = parseResponseFile(text);
    expect(file?.formTitle).toBe("개인연수비 신청");
    const filled = mapImportedResponse({
      sourceFields: file!.fields,
      sourceData: file!.data,
      targetFields: [
        field("t1", "shortText", "제목"),
        field("t2", "docResponse", "기안문"),
        field("t3", "select", "구분", { options: ["출장"] }),
      ],
      currentData: {},
    }).data;
    expect(filled).toEqual({ t1: "개인연수비", t2: "본문" });
  });

  it("refuses text that is not an Altsis response file", () => {
    expect(parseResponseFile("not json")).toBeNull();
    expect(parseResponseFile("[]")).toBeNull();
    expect(
      parseResponseFile(
        JSON.stringify({ kind: "other", version: 1, fields: [], data: {} }),
      ),
    ).toBeNull();
    expect(
      parseResponseFile(
        JSON.stringify({
          kind: RESPONSE_FILE_KIND,
          version: 99,
          fields: [],
          data: {},
        }),
      ),
    ).toBeNull();
    expect(
      parseResponseFile(
        JSON.stringify({
          kind: RESPONSE_FILE_KIND,
          version: 1,
          fields: {},
          data: {},
        }),
      ),
    ).toBeNull();
    expect(
      parseResponseFile(
        JSON.stringify({
          kind: RESPONSE_FILE_KIND,
          version: 1,
          fields: [],
          data: [],
        }),
      ),
    ).toBeNull();
  });

  it("refuses malformed or repeated fields", () => {
    const make = (list: unknown[]) =>
      JSON.stringify({
        kind: RESPONSE_FILE_KIND,
        version: 1,
        fields: list,
        data: {},
      });
    expect(
      parseResponseFile(make([{ _id: "", type: "shortText", label: "제목" }])),
    ).toBeNull();
    expect(
      parseResponseFile(make([{ _id: "a", type: 3, label: "제목" }])),
    ).toBeNull();
    expect(parseResponseFile(make(["a"]))).toBeNull();
    expect(
      parseResponseFile(
        make([
          { _id: "a", type: "shortText", label: "x" },
          { _id: "a", type: "shortText", label: "y" },
        ]),
      ),
    ).toBeNull();
    expect(
      parseResponseFile(
        make(
          Array.from({ length: 501 }, (_, i) => ({
            _id: `f${i}`,
            type: "shortText",
            label: "x",
          })),
        ),
      ),
    ).toBeNull();
  });

  it("drops values without a listed field and never trusts a manager mark", () => {
    const file = parseResponseFile(
      JSON.stringify({
        kind: RESPONSE_FILE_KIND,
        version: 1,
        fields: [
          {
            _id: "a",
            type: "shortText",
            label: "제목",
            permission: "owner",
            options: ["x", 3],
          },
        ],
        data: { a: "값", __proto__: { polluted: true }, extra: "버림" },
      }),
    );
    expect(file?.data).toEqual({ a: "값" });
    expect(file?.fields[0]).toMatchObject({
      permission: "respondent",
      options: ["x"],
    });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("responseFileName", () => {
  it("makes a safe file name from the form title", () => {
    expect(responseFileName("개인연수비 신청")).toBe(
      "개인연수비 신청.altsis.json",
    );
    expect(responseFileName('결재/기안: "연수"?')).toBe(
      "결재 기안   연수.altsis.json",
    );
    expect(responseFileName("  ")).toBe("응답.altsis.json");
  });
});
