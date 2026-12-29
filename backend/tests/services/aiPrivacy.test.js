import { hideContacts } from "../../src/services/aiPrivacy.js";
import { generateText, generateTextStream } from "../../src/services/aiProvider.js";

const PHONE = "010-1234-5678";
const OTHER_PHONE = "010-9999-0000";
const EMAIL = "parent@example.com";
const RRN = "100101-3123456";

describe("바깥 AI로 나가는 글의 연락처 가리기", () => {
  test("같은 값은 같은 별칭, 다른 값은 다른 번호로 가리고 답에서 되돌린다", () => {
    const { request, restore } = hideContacts({
      systemInstruction: `담당 ${EMAIL}`,
      messages: [{ role: "user", content: `어머니 ${PHONE}, 아버지 ${OTHER_PHONE}, 다시 ${PHONE}, ${RRN}` }],
    });
    expect(request.systemInstruction).toBe("담당 [이메일1]");
    expect(request.messages[0].content).toBe("어머니 [연락처1], 아버지 [연락처2], 다시 [연락처1], [개인정보1]");
    expect(restore({ text: "아버지는 [연락처2]입니다. [참고]" }).text).toBe(`아버지는 ${OTHER_PHONE}입니다. [참고]`);
  });

  test("글에 이미 적힌 별칭과 겹치지 않는다", () => {
    const { request, restore } = hideContacts({ messages: [{ role: "user", content: `[연락처1]은 비움. ${PHONE}` }] });
    expect(request.messages[0].content).toBe("[연락처1]은 비움. [연락처2]");
    expect(restore({ text: "[연락처1] [연락처2]" }).text).toBe(`[연락처1] ${PHONE}`);
  });

  test("도구 호출의 값은 가려 보내고 되돌려 받으며, 그림은 건드리지 않는다", () => {
    const image = { type: "image", mimeType: "image/png", data: "01012345678" };
    const { request, restore } = hideContacts({
      messages: [
        { role: "user", content: [{ type: "text", text: PHONE }, image] },
        { role: "assistant", content: "", toolCalls: [{ id: "a", name: "x", arguments: { to: [PHONE] } }] },
        { role: "tool", toolCallId: "a", content: `{"mail":"${EMAIL}"}` },
      ],
    });
    expect(request.messages[0].content).toEqual([{ type: "text", text: "[연락처1]" }, image]);
    expect(request.messages[1].toolCalls[0]).toEqual({ id: "a", name: "x", arguments: { to: ["[연락처1]"] } });
    expect(request.messages[2]).toMatchObject({ toolCallId: "a", content: '{"mail":"[이메일1]"}' });
    expect(restore({ text: "", toolCalls: [{ id: "b", name: "y", arguments: '{"mail":"[이메일1]"}' }] }).toolCalls[0].arguments).toBe(`{"mail":"${EMAIL}"}`);
  });
});

describe("모델 호출은 모두 이 길을 지난다", () => {
  const original = global.fetch;
  afterEach(() => {
    global.fetch = original;
  });
  const params = { provider: "openai", apiKey: "k", model: "gpt-4o-mini", messages: [{ role: "user", content: `학부모 ${PHONE}` }] };

  test("generateText", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: "연락: [연락처1]" } }] }) });
    const { text } = await generateText(params);
    expect(global.fetch.mock.calls[0][1].body).not.toContain(PHONE);
    expect(text).toBe(`연락: ${PHONE}`);
  });

  test("generateTextStream", async () => {
    const lines = ['data: {"choices":[{"delta":{"content":"연락: [연락"}}]}\n\n', 'data: {"choices":[{"delta":{"content":"처1]"}}]}\n\n', "data: [DONE]\n\n"];
    global.fetch = jest.fn().mockResolvedValue({ ok: true, body: new Response(lines.join("")).body });
    const { text } = await generateTextStream(params, () => {});
    expect(global.fetch.mock.calls[0][1].body).not.toContain(PHONE);
    expect(text).toBe(`연락: ${PHONE}`);
  });
});
