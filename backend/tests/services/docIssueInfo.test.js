import { draftIssueInfo, formSignLabels, issueDates, issuedInfo } from "../../src/services/docIssueInfo.js";
import { cleanSignLabel, copySigns, imageTypeOf, signsForForm } from "../../src/services/docSigns.js";
import { exportAdminForm, importAdminForm } from "../../src/services/templateConverter/adminForm.js";
import { studentInfo } from "../../src/services/docStudentInfo.js";
import { buildFormDraftDataCatalog } from "../../src/services/formDraftCatalog.js";

const cell = (location, type = "data") => ({ id: "c", type, dataText: ["학교장", { tag: "DATA", location }] });
const formOf = (...cells) => ({ type: "print", title: "재학증명서", data: [{ id: "b", type: "table", data: { columns: [1], table: [cells] } }] });
const SEAL = { label: "직인", key: "acad/docsign/s/a.png", height: 27, originalName: "seal.png" };

describe("발급 정보", () => {
  test("날짜는 학교 시간대의 그날이고, 꼴은 이름이 정한다", () => {
    const at = new Date("2026-12-28T21:00:00Z");
    expect(issueDates(at)).toEqual({ date: "2026년 12월 29일", dateDot: "2026. 12. 29.", dateEn: "December 29, 2026", year: "2026", month: "12", day: "29" });
    expect(issueDates(at, "America/New_York").date).toBe("2026년 12월 28일");
  });

  test("발급하기 전에는 번호와 서명이 없다", () => {
    const info = draftIssueInfo({ at: new Date("2026-12-28T21:00:00Z"), schoolName: "별빛학교" });
    expect(info.draft).toBe(true);
    expect(info).not.toHaveProperty("no");
    expect(info).not.toHaveProperty("sign");
  });

  test("발급본은 번호와 서명을 담는다", () => {
    expect(issuedInfo({ at: new Date("2026-12-28T21:00:00Z"), no: "2026-207", schoolName: "별빛학교", signs: { 직인: { key: "k" } } })).toMatchObject({ date: "2026년 12월 29일", no: "2026-207", school: "별빛학교", sign: { 직인: { key: "k" } } });
  });
});

describe("양식의 서명 자리", () => {
  test("그 학교의 데이터 칸만, 한 번씩", () => {
    const form = formOf(cell("sch//issue//sign//직인"), cell("sch//issue//sign//직인"), cell("sch//issue//sign//교장 서명"), cell("other//issue//sign//남의 것"), cell("sch//issue//sign//지운 칸", "paragraph"), cell("sch//issue//no"));
    expect(formSignLabels(form.data, "sch")).toEqual(["직인", "교장 서명"]);
    expect(formSignLabels(undefined, "sch")).toEqual([]);
  });

  test("등록되지 않은 서명이 있으면 발급할 수 없다", () => {
    const form = formOf(cell("sch//issue//sign//직인"));
    expect(signsForForm({ form, schoolKey: "sch", setting: { signs: [SEAL] } })).toEqual([SEAL]);
    expect(() => signsForForm({ form, schoolKey: "sch", setting: null })).toThrow(expect.objectContaining({ code: "DOC_SIGN_MISSING", status: 409, params: { label: "직인" } }));
    expect(signsForForm({ form: formOf(cell("sch//issue//date")), schoolKey: "sch", setting: null })).toEqual([]);
  });

  test("서명은 발급본 사본으로 뜨고, 못 뜨면 멈춘다", async () => {
    const copy = jest.fn(async () => {});
    const keyOf = (index) => `acad/docissue/i/sign${index}.png`;
    const { signs, files } = await copySigns({ academyId: "acad", signs: [SEAL], keyOf, copy });
    expect(copy).toHaveBeenCalledWith(SEAL.key, "acad/docissue/i/sign0.png");
    expect(signs).toEqual({ 직인: { key: "acad/docissue/i/sign0.png", originalName: "직인", height: 27 } });
    expect(files).toHaveLength(1);
    await expect(copySigns({ academyId: "acad", signs: [SEAL], keyOf, copy: async () => Promise.reject(new Error("s3")) })).rejects.toThrow("s3");
    await expect(copySigns({ academyId: "other", signs: [SEAL], keyOf, copy })).rejects.toMatchObject({ code: "DOC_SIGN_MISSING" });
  });

  test("템플릿으로 옮기면 받는 학교의 서명 자리가 된다", () => {
    const portable = exportAdminForm(formOf(cell("sch//issue//sign//직인"), cell("sch//issue//date")), "template");
    expect(portable.data[0].data.table[0][0].dataText[1].location).toBe("{{schoolId}}//issue//sign//직인");
    const applied = importAdminForm(portable, { schoolId: "next1" });
    expect(formSignLabels(applied.data, "next1")).toEqual(["직인"]);
  });

  test("Alter가 양식을 다듬을 때 발급 정보 자리를 알고 지우지 않는다", () => {
    const catalog = buildFormDraftDataCatalog({ schoolId: "bmr", schoolName: "별무리", formArchive: [] }, [], ["직인"]);
    expect(catalog.allowedLocations.has("bmr//issue//date")).toBe(true);
    expect(catalog.allowedLocations.has("bmr//issue//sign//직인")).toBe(true);
    expect(catalog.catalogText).toContain("bmr//issue//no (문서번호)");
  });
});

describe("학생 정보", () => {
  test("등록에 적힌 값이고, 없는 값은 빈 글이다", () => {
    expect(studentInfo({ userName: "가람", userId: "s1", grade: "2학년", group: "1반", teacherName: "나래", memos: ["비밀"] })).toEqual({ name: "가람", userId: "s1", grade: "2학년", group: "1반", teacher: "나래" });
    expect(studentInfo({ userName: "가람" })).toEqual({ name: "가람", userId: "", grade: "", group: "", teacher: "" });
  });

  test("템플릿으로 옮겨도 받는 학교의 자리가 되고, Alter가 다듬을 때 지우지 않는다", () => {
    const portable = exportAdminForm(formOf(cell("sch//student//name")), "template");
    expect(portable.data[0].data.table[0][0].dataText[1].location).toBe("{{schoolId}}//student//name");
    expect(importAdminForm(portable, { schoolId: "next1" }).data[0].data.table[0][0].dataText[1].location).toBe("next1//student//name");
    expect(buildFormDraftDataCatalog({ schoolId: "next1", formArchive: [] }).allowedLocations.has("next1//student//name")).toBe(true);
  });
});

describe("서명 파일", () => {
  test("이름에는 경로 글자를 쓸 수 없다", () => {
    expect(cleanSignLabel("  교장   서명 ")).toBe("교장 서명");
    for (const bad of ["", " ", "a/b", "가".repeat(31), null]) expect(cleanSignLabel(bad)).toBeNull();
  });

  test("그림인지는 파일 내용으로 본다", () => {
    const pad = Buffer.alloc(16);
    expect(imageTypeOf(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pad]))).toBe("image/png");
    expect(imageTypeOf(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), pad]))).toBe("image/jpeg");
    expect(imageTypeOf(Buffer.concat([Buffer.from("RIFF0000WEBP"), pad]))).toBe("image/webp");
    expect(imageTypeOf(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
    expect(imageTypeOf(undefined)).toBeNull();
  });
});
