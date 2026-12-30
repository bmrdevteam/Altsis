/** 모델을 부르는 길(aiProvider)은 진짜로 두고 네트워크만 가짜로 바꾼다. 나간 글을 그대로 볼 수 있다. */
const original = global.fetch;
let sent = [];

/** 모델이 받은 글을 보고 답을 만든다 */
export const answerWith = (answerOf) => {
  sent = [];
  global.fetch = jest.fn(async (_url, { body }) => {
    const { messages, stream } = JSON.parse(body);
    const content = messages.at(-1).content;
    const text = answerOf(typeof content === "string" ? content : content.map((part) => part.text || "").join("\n"));
    sent.push(body);
    if (!stream) return { ok: true, json: async () => ({ choices: [{ message: { content: text } }] }) };
    return { ok: true, body: new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`).body };
  });
};
export const sentText = () => sent.join("");
export const restoreNetwork = () => {
  global.fetch = original;
};
