/**
 * 화면 바로가기의 주소와 단추 글은 한 곳(tools/lib/screenPaths.js)에서 만든다(#2750).
 * 응답 보기 단추가 `?form=`으로 활동 고치기 화면을 열던 것은 도구마다 주소를 손으로 이은 탓이었다.
 */
import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import { saidOf } from "../../core/say.js";
import { appLinks } from "../lib/commitAccess.js";
import { boardPath, coursePath, editPath, postPath, respondPath, approvalLink, responsesLink, responsesPath, schoolTabPath } from "../lib/screenPaths.js";

const TOOLS = join(process.cwd(), "src/alter/tools");

describe("화면 바로가기 주소", () => {
  test("프런트가 여는 꼴 그대로다", () => {
    expect(boardPath("b1")).toBe("/boards/b1");
    expect(boardPath({ _id: "b1" })).toBe("/boards/b1");
    expect(postPath("b1", "p1")).toBe("/boards/b1/post/p1");
    expect(editPath("b1", "f1")).toBe("/boards/b1?form=f1&mode=edit#활동");
    expect(respondPath("b1", "f1")).toBe("/boards/b1?form=f1&mode=respond#활동");
    expect(coursePath("mentoring", { _id: "s1" })).toBe("/courses/mentoring/s1");
    expect(schoolTabPath("s1", "학기")).toBe("/admin/schools/s1#학기");
    expect(schoolTabPath("s1", "기록", "item=%EA%B0%80")).toBe("/admin/schools/s1?item=%EA%B0%80#기록");
  });

  test("응답 보기는 응답 화면(?sheet=)을 연다 — ?form=만 주면 고칠 수 있는 사람에게 고치기 화면이 열린다", () => {
    expect(responsesPath("b1", "f1")).toBe("/boards/b1?sheet=f1#활동");
    const link = responsesLink("현장체험학습 신청", "b1", "f1");
    expect(link).toEqual({ kind: "page", title: "「현장체험학습 신청」 응답 보기", path: "/boards/b1?sheet=f1#활동" });
    // 단추 글은 틀로 만든 글이라 다른 언어 화면이 옮긴다
    expect(saidOf(link.title)).toEqual({ key: "say.link.openResponses", params: { name: "현장체험학습 신청" } });
    expect(appLinks([link])[0].i18n).toEqual({ key: "say.link.openResponses", params: { name: "현장체험학습 신청" } });
    expect(responsesLink("가".repeat(40), "b1", "f1").title).toBe(`「${"가".repeat(30)}」 응답 보기`);
  });

  test("도구는 보드·수업·학교 관리 주소를 손으로 잇지 않는다", () => {
    const hand = [];
    for (const dir of ["defs", "lib"]) {
      for (const file of readdirSync(join(TOOLS, dir)).filter((name) => name.endsWith(".js") && name !== "screenPaths.js")) {
        const text = readFileSync(join(TOOLS, dir, file), "utf8");
        if (/`\/(boards|courses|admin\/schools)\/\$\{/.test(text)) hand.push(`${dir}/${file}`);
      }
    }
    expect(hand).toEqual([]);
  });
});

test("들어갈 수 없는 보드에서 온 결재는 응답 번호를 실은 주소로 연다", () => {
  const item = { boardId: "b1", formId: "f1", rowId: "r1", formTitle: "체험학습 신청" };
  expect(approvalLink(item)).toMatchObject({ path: "/boards/b1?sheet=f1#활동" });
  expect(approvalLink({ ...item, outside: true })).toMatchObject({ path: "/boards/b1?approval=r1#활동" });
});
