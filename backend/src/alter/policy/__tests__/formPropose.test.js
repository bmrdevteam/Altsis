import { runChatAgent } from "../../runners/chat/run.js";

test("live chat sends a form request straight to the form skill without asking the model", async () => {
  let generated = 0;
  const result = await runChatAgent({
    academyId: "eval",
    user: { _id: "admin-1", auth: "admin" },
    academy: { aiProvider: "openai", aiApiKey: "scripted-local-dev", aiModel: "gpt-4o-mini" },
    school: { _id: "school-1" },
    season: { _id: "season-1" },
    registration: { role: "teacher" },
    message: "시간표 양식을 만들어줘",
    generate: async () => {
      generated += 1;
      return { text: "읽기 전용입니다.", toolCalls: [] };
    },
  });
  expect(generated).toBe(0);
  // 싼 초안은 바로 실행한다. 이 테스트에는 실행기가 없어 실행기 없음 안내가 나온다(제안 카드는 내지 않는다).
  expect(result.confirmation).toBeNull();
  expect(result.draft).toBeNull();
  expect(result.text).toContain("실행기");
});
