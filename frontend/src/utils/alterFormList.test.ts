import { buildFormListSnapshot } from "utils/alterFormList";

const list = [
  { title: "출력용 시간표", type: "timetable", userName: "관리자" },
  { title: "A", type: "syllabus", userName: "모니카" },
  { title: "B", type: "print", userName: "조은길" },
  { title: "C", type: "print", archived: true, userName: "관리자" },
  { title: "D", type: "other", archived: true },
];

describe("buildFormListSnapshot (#1025)", () => {
  it("counts forms by their saved type, not by title", () => {
    const snap = buildFormListSnapshot(list, "전체");
    expect(snap.summary).toContain("지금 탭: 전체(표 3행)");
    expect(snap.summary).toContain("시간표 1 · 강의계획서 1 · 출력 1.");
    expect(snap.summary).toContain("보관됨 2(시간표 0 · 강의계획서 0 · 출력 1 · 기타 1)");
  });

  it("lists only the rows of the current tab, with their author", () => {
    const all = buildFormListSnapshot(list, "전체");
    expect(all.items?.map((i) => i.title)).toEqual(["출력용 시간표", "A", "B"]);
    expect(all.items?.[1].fields).toEqual({ 종류: "강의계획서", 작성자: "모니카" });
    expect(all.totalCount).toBe(3);
    expect(buildFormListSnapshot(list, "출력").items?.map((i) => i.title)).toEqual(["B"]);
    const kept = buildFormListSnapshot(list, "보관됨");
    expect(kept.items?.map((i) => i.title)).toEqual(["C", "D"]);
    expect(kept.items?.[1].fields).toEqual({ 종류: "기타", 작성자: "-", 상태: "보관됨" });
  });

  it("follows the search filter that the screen table uses", () => {
    expect(buildFormListSnapshot(list, "전체", [list[1]]).items?.map((i) => i.title)).toEqual(["A"]);
  });
});
