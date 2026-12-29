/** 템플릿 창의 갈래: 종류 다섯, 칸 셋, 이름 아래 한 줄. */
import { TTemplate } from "types/template";
import { onShelf, shelfOf, summaryOf, tabOf, tabsFor } from "./shelf";

const template = (extra: Partial<TTemplate>): TTemplate => ({ _id: "t", kind: "boardActivity", title: "이름", version: 1, academyId: "a", scope: "global", ...extra });

test("양식과 양식 세트는 학교 관리자에게만 보인다", () => {
  expect(tabsFor(false)).toEqual(["activity", "doc", "board"]);
  expect(tabsFor(true)).toEqual(["activity", "doc", "board", "form", "pack"]);
  expect((["timetable", "syllabus", "print"] as const).map(tabOf)).toEqual(["form", "form", "form"]);
  expect(tabOf("boardPost")).toBe("doc");
});

test("범위마다 보이는 칸이 정해지고, 「내 템플릿」은 범위와 상관없이 고칠 수 있는 것이다", () => {
  expect((["private", "school", "global"] as const).map((scope) => shelfOf({ scope }))).toEqual(["mine", "academy", "browse"]);
  const mine = template({ can: { edit: true, remove: true } });
  expect(onShelf(mine, "mine")).toBe(true);
  expect(onShelf(mine, "browse")).toBe(true);
  expect(onShelf(mine, "academy")).toBe(false);
});

test("「둘러보기」는 화면의 언어로 만든 것과 언어를 적지 않은 것만, 모든 언어를 켜면 다 보인다", () => {
  const english = template({ locale: "en" });
  expect(onShelf(english, "browse", "ko")).toBe(false);
  expect(onShelf(english, "browse")).toBe(true);
  expect(onShelf(template({}), "browse", "ko")).toBe(true);
});

test("이름 아래 줄: 보드는 담긴 수, 특징이 없으면 설명", () => {
  expect(summaryOf(template({ kind: "board", peek: { activities: [{ title: "가" }, { title: "나" }], posts: [{ title: "다" }] } }))).toBe("활동 2 · 문서 1");
  expect(summaryOf(template({ kind: "board", peek: { activities: [{ title: "가" }] } }))).toBe("활동 1");
  expect(summaryOf(template({ kind: "boardPost", description: "회의록 틀" }))).toBe("회의록 틀");
  expect(summaryOf(template({}))).toBe("");
});
