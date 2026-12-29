/** 기안을 써 달라는 말이면 낼 결재 양식을 턴 앞에 찾아 자리까지 읽어 둔다(2026-12-26 forms 측정: 양식을 앞에 두고도 못 찾아 1/8). */
import { worldOf } from "../../../eval/live/worlds/index.js";
import { depsForMode } from "../../../agent/runAlterAgent.js";
import { wantsPlan } from "../planTurn.js";
import { routeTurn, workDepsOf } from "../../../routing/routeTurn.js";
import { createAgentTools } from "../../../tools/registry.js";
import { loadFilingSeed } from "../../../tools/lib/filingSeed.js";

const ASK = "과학 실험 재료 구입 기안 올려 줘. 비커 10개에 개당 4,500원.";
const turn = (world, message = ASK, history = []) => {
  const { context, deps } = worldOf(world);
  const ctx = { academyId: "a", school: { _id: "s" }, user: { _id: "u", auth: "member", userId: "me", userName: "김하늘", academyId: "a" }, timeZone: "Asia/Seoul", pageContext: context, deps, turnFacts: {}, userMessage: message };
  const tools = createAgentTools({ ...depsForMode("chat", ctx), ...workDepsOf(routeTurn({ message, history, pageContext: context })) });
  return { ctx, tools, tool: (name) => tools.find((one) => one.name === name), seed: () => loadFilingSeed({ ctx, message, history, tools }) };
};

test.each(["proposal", "proposalAway"])("%s: 낼 양식의 자리·결재선·작성 규칙을 읽어 두고, 활동 이름 없이 부르면 그 양식이다", async (world) => {
  const one = turn(world);
  const seed = await one.seed();
  expect(seed.data).toContain("햇살학교 결재 시스템");
  expect(seed.data).toContain("행정(회람)");
  expect(seed.data.endsWith("</filing_form>")).toBe(true);
  expect(seed.data).not.toContain("truncated");
  expect(seed.note).toContain("submit_form_response");
  for (const activity of [undefined, "과학 실험 재료 구입"]) {
    const out = await one.tool("submit_form_response").execute(one.ctx, activity ? { activity } : {});
    expect(out.summary).toContain("햇살학교 결재 시스템");
  }
});

test("결재선을 두고 이미 말했으면 턴 앞 안내도 결재자를 물으라고 하지 않는다(#2847 69묶음)", async () => {
  expect((await turn("proposal").seed()).note).toContain("지난 결재선도 없는 결재자");
  const { note } = await turn("proposal", `${ASK} 결재선은 그대로 둬.`).seed();
  expect(note).toContain("「결재선은 그대로 둬」라고 이미 말했습니다");
  expect(note).not.toContain("지난 결재선도 없는 결재자");
});

test("고치는 말도 앞 기안의 양식으로 잇고, 다른 말·묻는 말은 읽지 않는다", async () => {
  const history = [{ role: "user", content: ASK }, { role: "assistant", content: "카드를 확인하세요." }];
  const fix = await turn("proposalAway", "비커는 8개로 줄여 줘.", history).seed();
  expect(fix.note).toContain("바뀐 것만");
  expect(await turn("proposalAway", "내일 회의 일정 알려 줘", history).seed()).toBeNull();
  expect(await turn("proposalAway", "비커는 8개로 줄여 줘.").seed()).toBeNull();
});

test("사용자가 따옴표로 부른 다른 활동은 찾아 둔 양식으로 바꾸지 않는다", async () => {
  const one = turn("proposal", "「출장 신청」 기안 올려 줘");
  await one.seed();
  const out = await one.tool("submit_form_response").execute(one.ctx, { activity: "출장 신청" });
  expect(out.error).toBeTruthy();
});

test("기안 올리기는 계획 카드 없이 바로 확인 카드로 간다", () => {
  expect(wantsPlan({ input: { message: ASK }, ctx: {} })).toBe(false);
  expect(wantsPlan({ input: { message: "내일 10시에 회의 일정 넣어 줘" }, ctx: {} })).toBe(true);
});
