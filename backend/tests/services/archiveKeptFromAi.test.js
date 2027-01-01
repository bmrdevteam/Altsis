/**
 * 「AI에 보내지 않기」로 둔 기록 항목은 Alter의 모든 길에서 빠진다(utils/archiveKeptFromAi.js).
 */
import { isLabelKeptFromAi, withKeptFlags, withoutKeptRecords } from "../../src/utils/archiveKeptFromAi.js";
import { canReadArchiveItem } from "../../src/services/alterSearchCatalog.js";
import { exportRecordForm, importRecordForm } from "../../src/services/templateConverter/schoolForms.js";
import { recordsLine } from "../../src/alter/tools/lib/recordTallies.js";
import { cleanList } from "../../src/alter/tools/lib/recordFormPlan.js";
import { archiveRows } from "../../src/alter/tools/lib/goalProgress.js";
import saveStudentRecords from "../../src/alter/tools/defs/saveStudentRecords.tool.js";

const counsel = { label: "상담 기록", dataType: "array", fields: [{ label: "내용", type: "input" }], authTeacher: "viewAndEditStudents", authManager: "viewAndEdit", keepFromAi: true };
const reading = { ...counsel, label: "독서 활동", keepFromAi: false };
const school = { _id: "school1", formArchive: [counsel, reading] };

describe("AI에 보내지 않는 기록 항목", () => {
  test("보기 권한이 있는 교사에게도 Alter는 읽지 않는다", () => {
    const who = [{ _id: "t1", auth: "member" }, { role: "teacher" }, { user: "s1" }];
    expect(canReadArchiveItem(counsel, ...who)).toBe(false);
    expect(canReadArchiveItem(reading, ...who)).toBe(true);
    expect(canReadArchiveItem({ ...counsel, keepFromAi: undefined }, ...who)).toBe(true);
  });

  test("몇 명이 적혀 있는지도 세지 않는다", async () => {
    const docs = [{ data: { "상담 기록": [{ 내용: "글" }], "독서 활동": [{ 내용: "글" }] } }];
    const ctx = { academyId: "a", deps: { loadArchiveDocs: async () => docs } };
    const line = await recordsLine(ctx, "s", [counsel, reading]);
    expect(line).toContain("독서 활동");
    expect(line).not.toContain("상담 기록");
    expect(await recordsLine(ctx, "s", [counsel])).toBe("");
    expect(archiveRows([{ label: "상담 기록", count: 2, keepFromAi: true }, { label: "독서 활동", count: 2 }]).map((row) => row.label)).toEqual(["독서 활동"]);
  });

  test("저장 카드를 만들지 않고 까닭을 말한다", async () => {
    const run = {
      academyId: "eval",
      user: { _id: "u1", academyId: "eval" },
      school: { _id: "school1" },
      seasonId: "season1",
      deps: { loadArchiveTarget: async () => ({ items: [{ item: reading, scope: "all" }], regs: [], allItems: [counsel, reading] }) },
    };
    const plan = await saveStudentRecords.propose(run, { item: "상담 기록", entries: [{ student: "김하늘", field: "내용", value: "글" }] });
    expect(plan.error).toBe("KEPT_FROM_AI");
    expect(plan.summary).toContain("AI에 보내지 않기로 한 기록 항목");
  });

  test("화면이 보낸 막힌 항목의 값은 뺀다", () => {
    const page = { pageType: "archive", archiveLabel: "상담 기록", label: "상담 기록", rows: [{ values: { 내용: "글" } }], chatSnapshot: { items: [1] }, sourceText: "글" };
    expect(withoutKeptRecords(page, school)).toEqual({ pageType: "archive", archiveLabel: "상담 기록", label: "상담 기록" });
    const open = { ...page, archiveLabel: "독서 활동", label: "독서 활동" };
    expect(withoutKeptRecords(open, school)).toBe(open);
    expect(isLabelKeptFromAi(undefined, "상담 기록")).toBe(false);
  });

  test("문서함이 보낸 글에 막힌 항목이 들었으면 값을 뺀다", () => {
    const ask = (archiveLabels) => ({ pageType: "docs", label: "생활기록부", chatSnapshot: { items: [1], archiveLabels }, sourceText: "붙인 파일" });
    const review = (archiveLabels) => ({ pageType: "docs", label: "생활기록부", documentText: "글", fieldNames: ["내용"], archiveLabels });
    const rest = { pageType: "docs", label: "생활기록부" };
    expect(withoutKeptRecords(ask(["독서 활동", "상담 기록"]), school)).toEqual({ ...rest, sourceText: "붙인 파일" });
    expect(withoutKeptRecords(review(["상담 기록"]), school)).toEqual({ ...rest, archiveLabels: ["상담 기록"] });
    // 이름을 보내지 않는 예전 화면은 막힌 항목이 있는 학교에서만 뺀다
    expect(withoutKeptRecords(ask(undefined), school)).toEqual({ ...rest, sourceText: "붙인 파일" });
    for (const [context, where] of [[ask(["독서 활동"]), school], [review([]), school], [ask(undefined), { formArchive: [reading] }], [rest, school]]) {
      expect(withoutKeptRecords(context, where)).toBe(context);
    }
  });

  test("이 값을 모르는 화면이나 Alter가 양식을 저장해도 풀리지 않는다", () => {
    const { keepFromAi, ...old } = counsel;
    expect(withKeptFlags([old, reading], school.formArchive)[0].keepFromAi).toBe(true);
    expect(withKeptFlags([{ ...old, keepFromAi: false }], school.formArchive)[0].keepFromAi).toBe(false);
    expect(cleanList([counsel])[0].keepFromAi).toBe(true);
    expect("keepFromAi" in cleanList([reading])[0]).toBe(false);
  });

  test("양식 세트로 옮겨도 막힌 채로 간다", () => {
    expect(importRecordForm(exportRecordForm(counsel, "template")).keepFromAi).toBe(true);
    expect("keepFromAi" in exportRecordForm(reading, "template")).toBe(false);
  });
});
