/** 템플릿 사본의 셈: 이름, 떼어 낸 본문, 올릴 파일, 보드와 양식 세트에 담긴 것 */
import { TTemplateDetail } from "types/template";
import { copyTitle, draftOf, fileOf, groupsOf, partIn, TITLE_MAX, withPart } from "./copyDraft";

const detail = (extra: object): TTemplateDetail => ({ _id: "t1", kind: "boardActivity", title: "기안", version: 2, academyId: "ac", scope: "global", locale: "ko", category: "request", createdByName: "한지우", payload: { title: "기안", description: "처음", fields: [] }, ...extra }) as TTemplateDetail;

test("사본의 이름은 이미 있는 이름과 겹치지 않는다", () => {
  expect(copyTitle("기안", ["기안"])).toBe("기안 사본");
  expect(copyTitle("기안", ["기안 사본", "기안 사본 2"])).toBe("기안 사본 3");
  expect(copyTitle("가".repeat(200), [])).toHaveLength(TITLE_MAX);
});

test("사본을 고쳐도 원본은 그대로고, 만든 사람은 파일에 담기지 않는다", () => {
  const source = detail({});
  const draft = draftOf(source, "기안 사본");
  draft.payload.fields.push({ label: "제목" });
  expect(source.payload).toEqual({ title: "기안", description: "처음", fields: [] });
  expect(fileOf({ ...draft, title: "지출 기안", description: "고친 설명" })).toEqual({
    format: "altsis-template",
    kind: "boardActivity",
    locale: "ko",
    version: 2,
    title: "지출 기안",
    description: "고친 설명",
    category: "request",
    payload: { title: "지출 기안", description: "고친 설명", fields: [{ label: "제목" }] },
  });
});

test("보드에 담긴 활동과 문서를 하나씩 바꾸고 뺀다", () => {
  const board = draftOf(detail({ kind: "board", payload: { name: "학급", activities: [{ title: "조사" }, { title: "상담" }], posts: [{ title: "규칙" }] } }), "학급 사본");
  expect(board.payload.name).toBe("학급 사본");
  const [activities, posts] = groupsOf(board);
  expect(activities.parts.map(({ name, kind }) => [name, kind])).toEqual([["조사", "boardActivity"], ["상담", "boardActivity"]]);
  expect(posts.parts.map(({ name, kind }) => [name, kind])).toEqual([["규칙", "boardPost"]]);
  expect(partIn(board, activities.parts[1])).toEqual({ title: "상담" });
  const changed = withPart(board, activities.parts[1], { title: "상담 신청" });
  const removed = withPart(changed, activities.parts[0], null);
  expect(removed.payload.activities).toEqual([{ title: "상담 신청" }]);
  expect(board.payload.activities).toHaveLength(2);
  expect(groupsOf(withPart(removed, posts.parts[0], null)).map(({ key }) => key)).toEqual(["activities"]);
});

test("양식 세트는 양식만 고칠 수 있고, 기록 양식과 평가 항목은 뺄 수만 있다", () => {
  const pack = draftOf(
    detail({ kind: "pack", payload: { pack: "기본", formArchive: [{ label: "출결" }], formEvaluation: [{ label: "점수" }], forms: [{ type: "print", title: "성적표" }, { type: "timetable", title: "시간표" }] } }),
    "기본 사본",
  );
  expect(pack.payload.pack).toBe("기본 사본");
  const parts = groupsOf(pack).flatMap((group) => group.parts);
  expect(parts.map(({ name, kind, at }) => [name, kind, at])).toEqual([
    ["출결", undefined, 0],
    ["점수", undefined, 0],
    ["시간표", "timetable", 1],
    ["성적표", "print", 0],
  ]);
  expect(withPart(pack, parts[2], null).payload.forms).toEqual([{ type: "print", title: "성적표" }]);
});
