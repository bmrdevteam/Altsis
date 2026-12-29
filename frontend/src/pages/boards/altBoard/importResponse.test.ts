import {
  importPreviewLines,
  importedValues,
  mapImportedResponse,
} from "./importResponse";

type F = Parameters<typeof mapImportedResponse>[0]["sourceFields"][number];

const field = (
  _id: string,
  type: string,
  label: string,
  extra: Partial<F> = {},
): F => ({ _id, type, label, permission: "respondent", ...extra }) as F;

const run = (
  sourceFields: F[],
  sourceData: Record<string, unknown>,
  targetFields: F[],
  currentData: Record<string, unknown> = {},
) =>
  mapImportedResponse({ sourceFields, sourceData, targetFields, currentData })
    .data;

describe("mapImportedResponse", () => {
  it("fills fields whose name and type both match", () => {
    const data = run(
      [
        field("s1", "shortText", "제목"),
        field("s2", "docResponse", "기안문"),
        field("s3", "date", "날짜"),
      ],
      { s1: "개인연수비", s2: "본문입니다", s3: "2026-12-22" },
      [
        field("t1", "shortText", " 제목 "),
        field("t2", "docResponse", "기안문"),
        field("t3", "shortText", "날짜"),
      ],
    );
    expect(data).toEqual({ t1: "개인연수비", t2: "본문입니다" });
  });

  it("leaves fields I have already answered", () => {
    const data = run(
      [field("s1", "shortText", "제목"), field("s2", "longText", "사유")],
      { s1: "가져올 제목", s2: "가져올 사유" },
      [field("t1", "shortText", "제목"), field("t2", "longText", "사유")],
      { t1: "쓰던 제목" },
    );
    expect(data).toEqual({ t2: "가져올 사유" });
  });

  it("treats an untouched document template as empty and an edited one as answered", () => {
    const source = [field("s1", "docResponse", "기안문", { content: "틀" })];
    const target = [
      field("t1", "docResponse", "기안문", { content: "다른 틀" }),
    ];
    expect(run(source, { s1: "쓴 글" }, target, { t1: "다른 틀" })).toEqual({
      t1: "쓴 글",
    });
    expect(
      run(source, { s1: "쓴 글" }, target, { t1: "내가 고친 글" }),
    ).toEqual({});
    expect(run(source, { s1: "틀" }, target)).toEqual({});
  });

  it("does not bring approval, people, signature, file, AI chat or manager fields", () => {
    const types = [
      "approval",
      "circulation",
      "userSelect",
      "signature",
      "drawing",
      "aiChat",
      "file",
      "content",
    ];
    const source = types.map((type, i) => field(`s${i}`, type, "칸"));
    const target = types.map((type, i) => field(`t${i}`, type, "칸"));
    const sourceData = Object.fromEntries(
      source.map((f) => [f._id, [{ userId: "u1", key: "k", url: "x" }]]),
    );
    expect(run(source, sourceData, target)).toEqual({});
    expect(
      run(
        [field("s1", "shortText", "평가", { permission: "owner" })],
        { s1: "관리자 글" },
        [field("t1", "shortText", "평가")],
      ),
    ).toEqual({});
    expect(
      run([field("s1", "shortText", "평가")], { s1: "글" }, [
        field("t1", "shortText", "평가", { permission: "owner" }),
      ]),
    ).toEqual({});
  });

  it("keeps only choices the current form offers", () => {
    const source = [
      field("s1", "select", "구분"),
      field("s2", "multiSelect", "요일"),
      field("s3", "radio", "유형"),
    ];
    const target = [
      field("t1", "select", "구분", { options: ["연수", "출장"] }),
      field("t2", "multiSelect", "요일", { options: ["월", "수"] }),
      field("t3", "radio", "유형", { options: ["가", "나"] }),
    ];
    expect(
      run(source, { s1: "연수", s2: ["월", "화", "수"], s3: "다" }, target),
    ).toEqual({ t1: "연수", t2: ["월", "수"] });
    expect(run(source, { s1: "휴가", s2: ["화"], s3: "다" }, target)).toEqual(
      {},
    );
  });

  it("pairs repeated name-and-type fields in order, keeping their places", () => {
    const source = [
      field("s1", "shortText", "항목"),
      field("s2", "shortText", "항목"),
    ];
    const target = [
      field("t1", "shortText", "항목"),
      field("t2", "shortText", "항목"),
      field("t3", "shortText", "항목"),
    ];
    expect(run(source, { s1: "첫째", s2: "둘째" }, target)).toEqual({
      t1: "첫째",
      t2: "둘째",
    });
    expect(
      run(source, { s1: "첫째", s2: "둘째" }, target, { t1: "쓰던 것" }),
    ).toEqual({ t2: "둘째" });
  });

  it("copies values so the source response is not shared", () => {
    const value = { url: "https://example.com", title: "참고" };
    const data = run([field("s1", "link", "참고 링크")], { s1: value }, [
      field("t1", "link", "참고 링크"),
    ]);
    expect(data.t1).toEqual(value);
    expect(data.t1).not.toBe(value);
  });

  it("reports answered fields as conflicts instead of overwriting them", () => {
    const result = mapImportedResponse({
      sourceFields: [
        field("s1", "shortText", "제목"),
        field("s2", "docResponse", "기안문"),
        field("s3", "longText", "사유"),
      ],
      sourceData: { s1: "새 제목", s2: "같은 글", s3: "새 사유" },
      targetFields: [
        field("t1", "shortText", "제목"),
        field("t2", "docResponse", "기안문"),
        field("t3", "longText", "사유"),
        field("t4", "date", "날짜"),
      ],
      currentData: { t1: "쓰던 제목", t2: "같은 글" },
    });
    expect(result.data).toEqual({ t3: "새 사유" });
    expect(result.conflicts).toEqual({ t1: "새 제목" });
    expect(result.matched).toBe(3);
  });

  it("tells apart 'no such fields' from 'nothing to bring'", () => {
    const none = mapImportedResponse({
      sourceFields: [field("s1", "shortText", "제목")],
      sourceData: { s1: "값" },
      targetFields: [field("t1", "shortText", "이름")],
      currentData: {},
    });
    expect(none).toEqual({ data: {}, conflicts: {}, matched: 0 });
    const empty = mapImportedResponse({
      sourceFields: [field("s1", "shortText", "제목")],
      sourceData: {},
      targetFields: [field("t1", "shortText", "제목")],
      currentData: {},
    });
    expect(empty).toEqual({ data: {}, conflicts: {}, matched: 1 });
  });

  it("returns nothing for missing data or fields", () => {
    expect(
      mapImportedResponse({
        sourceFields: [],
        sourceData: null,
        targetFields: [],
        currentData: undefined,
      }).data,
    ).toEqual({});
    expect(
      run([field("s1", "shortText", "제목")], {}, [
        field("t1", "shortText", "제목"),
      ]),
    ).toEqual({});
  });
});

describe("importPreviewLines / importedValues", () => {
  const target = [
    field("t1", "text", "제목"),
    field("t2", "richText", "기안문"),
    field("t3", "text", "비고"),
  ];
  const result = mapImportedResponse({
    sourceFields: [
      field("s1", "text", "제목"),
      field("s2", "richText", "기안문"),
      field("s3", "text", "비고"),
    ],
    sourceData: {
      s1: "겨울 캠프 품의",
      s2: '<p>1. <b>예산계획</b>&nbsp;버스</p><img src="data:image/png;base64,AAAA"/>',
      s3: "",
    },
    targetFields: target,
    currentData: { t1: "이미 쓴 제목" },
  });

  it("lists what will go in, in the form's order, as readable text", () => {
    expect(importPreviewLines(result, target)).toEqual([
      { fieldId: "t1", label: "제목", text: "겨울 캠프 품의", replaces: true },
      {
        fieldId: "t2",
        label: "기안문",
        text: "1. 예산계획 버스",
        replaces: false,
      },
    ]);
  });

  it("fills only empty fields unless replacing is chosen", () => {
    expect(Object.keys(importedValues(result, false))).toEqual(["t2"]);
    expect(Object.keys(importedValues(result, true)).sort()).toEqual([
      "t1",
      "t2",
    ]);
  });
});
