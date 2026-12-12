import { actionLabels, actionTableLine, toolActions, workActionTable } from "../work/actions.js";
import { WORK_SKILLS, workFlowNote } from "../work/index.js";
import { listTools } from "../../tools/registry.js";

// 이음오피스 아이디어 2: 할 수 있는 동작 표를 도구 정의(zod action)에서 만들고, 하지 않는 일은 같은 표에 둔다.
const TOOLS = listTools();
const skill = (id) => WORK_SKILLS.find((one) => one.id === id);

describe("업무 동작 표", () => {
  test("설명에서 값마다 짧은 말을 뽑는다(괄호 안 쉼표, 묶은 값)", () => {
    const labels = actionLabels(
      ["duplicate", "addMembers", "removeMembers"],
      "duplicate 보드 복제(새 학기용, 활동·글을 비공개로), addMembers/removeMembers 구성원"
    );
    expect(labels).toEqual({ duplicate: "보드 복제", addMembers: "구성원 더하기", removeMembers: "구성원 빼기" });
  });

  test("관리자 양식 표: manage_form의 네 동작과 하지 않는 일(삭제·권한)", () => {
    const table = workActionTable(skill("form-admin"), TOOLS);
    expect(table.filter((row) => row.tool === "manage_form").map((row) => row.label)).toEqual(["이름 바꾸기", "양식 하나 복사", "보관", "보관 풀기"]);
    const no = table.filter((row) => !row.available);
    expect(no.map((row) => row.label)).toEqual(["양식 삭제", "양식 권한"]);
    expect(no[1].where).toContain("「권한」");
    expect(actionTableLine(skill("form-admin"), TOOLS)).toBe(
      "  관리자 양식: 할 수 있는 동작 manage_form(이름 바꾸기 / 양식 하나 복사 / 보관 / 보관 풀기). 하지 않는 일 양식 삭제, 양식 권한(화면에서). 이 밖의 동작은 지어내거나 다른 동작으로 바꾸지 마세요."
    );
  });

  test("말한 업무에만 흐름 줄 아래 표가 붙고, 도구가 안 실리면 동작은 빠진다", () => {
    const note = workFlowNote(["formAdmin"], "시간표 양식 이름 바꿔 줘", TOOLS);
    expect(note).toContain("manage_form(이름 바꾸기");
    expect(workFlowNote(["formAdmin"], "내일 일정 알려 줘", TOOLS)).toBe("");
    expect(workFlowNote(["formAdmin"], "시간표 양식 이름 바꿔 줘", [])).not.toContain("할 수 있는 동작");
  });

  test("계약: 업무 스킬의 쓰기 도구는 action 값마다 설명이 있고, 하지 않는 일마다 이름이 있다", () => {
    const missing = [];
    for (const one of WORK_SKILLS) {
      for (const name of one.tools) {
        const tool = TOOLS.find((t) => t.name === name);
        if (!tool) continue;
        for (const row of toolActions(tool)) if (row.action && row.label === row.action) missing.push(`${name}.${row.action}`);
      }
      expect(one.cannotLabels).toHaveLength(one.notFor.length);
    }
    expect(missing).toEqual([]);
  });

  test("계약: action 값을 가진 쓰기 도구는 어느 업무 스킬 표에 든다", () => {
    const listed = new Set(WORK_SKILLS.flatMap((one) => one.tools));
    const writes = TOOLS.filter((tool) => tool.readOnly !== true && toolActions(tool).some((row) => row.action));
    expect(writes.map((tool) => tool.name).filter((name) => !listed.has(name))).toEqual([]);
  });
});
