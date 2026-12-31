/** 1:1 메시지 읽기는 관리자가 켠 학원에서, 사람이 부탁한 교사 대화에만 열린다(사용자 결정 2026-12-31). */
import { allowListedTool, buildSkillGate } from "../../policy/skillGate.js";
import { getTool } from "../../tools/registry.js";
import { depsForMode } from "../runAlterAgent.js";

const tool = getTool("read_direct_messages");

describe("누가 언제 쓸 수 있는가", () => {
  const on = { alterDmReadEnabled: true, chatEnabled: true, plans: { shift: { enabled: true } } };
  const listed = (academy, extra = {}, mode = "chat") => {
    const turn = { user: { auth: "member" }, registration: { role: "teacher" }, academy, school: { _id: "s" }, ...extra };
    return tool.include(depsForMode(mode, turn)) && allowListedTool(tool, buildSkillGate(turn));
  };

  it("관리자가 켠 학원의 교사 대화에서만 싣는다", () => {
    expect(listed(on)).toBe(true);
    expect(listed({ ...on, alterDmReadEnabled: undefined })).toBe(false);
    expect(listed({ ...on, alterDmReadEnabled: false, alterDmEnabled: true })).toBe(false);
    expect(listed({ ...on, chatEnabled: false })).toBe(false);
    expect(listed(on, { school: { _id: "s", chatEnabled: false } })).toBe(false);
    expect(listed(on, { registration: { role: "student" }, user: { auth: "student" } })).toBe(false);
    for (const mode of ["schedule", "event"]) expect(listed(on, {}, mode)).toBe(false);
  });

  it("꺼져 있으면 메시지를 말한 턴에만 켜는 곳을 알린다", () => {
    const hint = tool.disabledHint;
    expect(hint({ mode: "chat", work: ["board"] })).toContain("「1:1 메시지 읽기」");
    expect(hint({ mode: "chat", work: ["form"] })).toBe("");
    expect(hint({ mode: "chat" })).toBe("");
    expect(hint({ mode: "chat", work: ["board"], alterDmReadEnabled: true })).toBe("");
  });

  it("외부 AI 연결에는 내보내지 않는다", () => {
    expect(tool).toMatchObject({ mcp: "off", readOnly: true, untrustedOutput: true, studentData: true });
  });
});
