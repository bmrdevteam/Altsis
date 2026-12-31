/** 1:1 메시지 읽기를 끈 학원에서는 모델 없이 꺼져 있다고 답한다(directClosed.js). */
import { asksDirectRead } from "../../../routing/directRead.js";
import { runChatAgent } from "../run.js";
import { quickFirst } from "../../../../routes/alterTurnSkill.js";

const ask = async (message, academy = {}, context = {}) => {
  const generate = jest.fn(async () => ({ text: "에이전트 답", toolCalls: [], usage: { totalTokens: 1 } }));
  const out = await runChatAgent({ academyId: "a", academy: { plans: { shift: { enabled: true } }, chatEnabled: true, ...academy }, school: { _id: "s" }, registration: { role: "teacher" }, user: { _id: "u", auth: "member" }, context, message, generate });
  return { out, generate };
};

test.each([
  ["안 읽은 1:1 메시지 정리해 줘", true],
  ["1:1 메시지 온 거 보여 줘", true],
  ["하늘 선생님께 1:1 메시지 보내 줘", false],
  ["1:1 메시지 화면 열어 줘", false],
  ["안 읽은 글 정리해 줘", false],
  ["1:1 메시지 보내는 법 알려 줘", false],
  ["1:1 메시지로 보낼 글 써 줘", false],
  ["상담 1:1로 하는 법 알려 줘", false],
])("받은 메시지를 읽어 달라는 말: %s", (message, yes) => {
  expect(asksDirectRead(message)).toBe(yes);
});

test("끈 학원이면 에이전트도 모델 없이 꺼져 있다고 답하고, 켠 학원이면 하던 길로 간다", async () => {
  const off = await ask("안 읽은 1:1 메시지 정리해 줘");
  expect(off.out.text).toContain("「1:1 메시지 읽기」가 꺼져 있어");
  expect(off.generate).not.toHaveBeenCalled();
  const on = await ask("안 읽은 1:1 메시지 정리해 줘", { alterDmReadEnabled: true });
  expect(on.out.text).not.toContain("꺼져 있어");
});

test("챗봇도 이 답을 먼저 받는다", async () => {
  const run = jest.fn(async () => ({ text: "꺼져 있어 읽지 못합니다." }));
  const { result } = await quickFirst(run, { runAs: "chat", message: "안 읽은 1:1 메시지 정리해 줘" }, {});
  expect(result.text).toContain("꺼져 있어");
  expect(run).toHaveBeenCalledTimes(1);
});
