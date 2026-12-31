import { hidePersonal } from "../../src/services/aiPrivacy.js";
import { generateText, generateTextStream } from "../../src/services/aiProvider.js";

const PHONE = "010-1234-5678";
const OTHER_PHONE = "010-9999-0000";
const EMAIL = "parent@example.com";
const RRN = "100101-3123456";

describe("바깥 AI로 나가는 글의 연락처 가리기", () => {
  test("같은 값은 같은 별칭, 다른 값은 다른 번호로 가리고 답에서 되돌린다", () => {
    const { request, restore } = hidePersonal({
      systemInstruction: `담당 ${EMAIL}`,
      messages: [{ role: "user", content: `어머니 ${PHONE}, 아버지 ${OTHER_PHONE}, 다시 ${PHONE}, ${RRN}` }],
    });
    expect(request.systemInstruction).toBe("담당 [이메일1]");
    expect(request.messages[0].content).toBe("어머니 [연락처1], 아버지 [연락처2], 다시 [연락처1], [개인정보1]");
    expect(restore({ text: "아버지는 [연락처2]입니다. [참고]" }).text).toBe(`아버지는 ${OTHER_PHONE}입니다. [참고]`);
  });

  test("글에 이미 적힌 별칭과 겹치지 않는다", () => {
    const { request, restore } = hidePersonal({ messages: [{ role: "user", content: `[연락처1]은 비움. ${PHONE}` }] });
    expect(request.messages[0].content).toBe("[연락처1]은 비움. [연락처2]");
    expect(restore({ text: "[연락처1] [연락처2]" }).text).toBe(`[연락처1] ${PHONE}`);
  });

  test("도구 호출의 값은 가려 보내고 되돌려 받으며, 그림은 건드리지 않는다", () => {
    const image = { type: "image", mimeType: "image/png", data: "01012345678" };
    const { request, restore } = hidePersonal({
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

describe("바깥 AI로 나가는 글의 학생 이름 가리기", () => {
  const studentNames = ["김민준", "박수아", "이지원", "최민준", "김산", "John Smith", "학생"];
  const hide = (content, names = studentNames) => {
    const { request, restore } = hidePersonal({ systemInstruction: "초안을 쓴다", messages: [{ role: "user", content }], studentNames: names });
    return { sent: request.messages[0].content, system: request.systemInstruction, back: (text) => restore({ text }).text };
  };

  test("이름과 성을 뺀 이름을 같은 학생의 별칭으로 가리고 되돌린다", () => {
    const text = "김민준\n민준이가 발표함. 민준이 부분을 고쳐 줘. 박수아와 수아가 도움";
    const { sent, system, back } = hide(text);
    expect(sent).toBe("[학생1]\n[학생1 이름]이가 발표함. [학생1 이름]이 부분을 고쳐 줘. [학생2]와 [학생2 이름]가 도움");
    expect(system).toContain("이름을 가린 것");
    expect(back(sent)).toBe(text);
  });

  test("되돌린 이름에 조사를 맞춘다", () => {
    const { back } = hide("박수아, 김민준");
    expect(back("[학생1]은 [학생2]와 [학생1]을 도왔고 [학생2]으로 [학생2]이었다")).toBe("박수아는 김민준과 박수아를 도왔고 김민준으로 김민준이었다");
  });

  test("보통 말은 성까지 적힌 학생이 함께 있을 때도 부르는 꼴이 아니면 두고, 가려도 그대로 돌아온다", () => {
    expect(hide("이지원\n진로 지원을 받음. 지원 사업").sent).toBe("[학생1]\n진로 지원을 받음. 지원 사업");
    expect(hide("지원이 필요하고 수아가 옴").sent).toBe("지원이 필요하고 수아가 옴");
    const both = hide("이지원\n지원이 필요함");
    expect(both.back(both.sent)).toBe("이지원\n지원이 필요함");
  });

  test("성을 뺀 이름이 같은 두 학생은 누구인지 정하지 않는다", () => {
    const { sent, back } = hide("김민준, 최민준, 민준이가");
    expect(sent).toBe("[학생1], [학생2], [이름1]이가");
    expect(back(sent)).toBe("김민준, 최민준, 민준이가");
  });

  test("두 글자 이름과 영문 이름은 낱말로 있을 때만, 사람을 가리키지 않는 이름은 가리지 않는다", () => {
    expect(hide("김산이 김산에서 학생 John Smith Johnson").sent).toBe("[학생1]이 김산에서 학생 [학생2] Johnson");
  });

  test("성까지 적힌 이름만 보냈어도 성 없이 부른 별칭을 되돌린다", () => {
    const { sent, back } = hide("김민준, 박수아, 홍길동09, 김산", [...studentNames, "홍길동09"]);
    expect(sent).toBe("[학생1], [학생2], [학생3], [학생4]");
    expect(back("[학생1 이름]의 글. [학생2 이름]은/는 발표함. [학생3 이름]의 보고서. [학생4 이름]이 정리함")).toBe("민준의 글. 수아는 발표함. 홍길동09의 보고서. 김산이 정리함");
  });

  test("조사를 둘 다 적은 답은 이름에 맞는 하나만 남긴다", () => {
    const { back } = hide("김민준, 이수아", ["김민준", "이수아"]);
    expect(back("[학생1]은/는 발표함. [학생2]은(는) 정리함. [학생2]이/가 도움. [학생1]과/와 함께")).toBe("김민준은 발표함. 이수아는 정리함. 이수아가 도움. 김민준과 함께");
    expect(back("[학생1]은 / 는, [학생3]은/는")).toBe("김민준은 / 는, [학생3]은/는");
  });

  test("가릴 이름이 없으면 글과 지침이 그대로다", () => {
    expect(hide("봄 소풍 안내")).toMatchObject({ sent: "봄 소풍 안내", system: "초안을 쓴다" });
    expect(hide("김민준", []).sent).toBe("김민준");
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
