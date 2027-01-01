/** 챗봇 답을 쓰는 대로 보내기: 끝난 답과 같은 손질을 거치고, 나눠 받기를 거절하는 모델은 한 번에 받는다. */
import { maskSensitiveText } from "../../src/alter/core/safety.js";
import { writeLive } from "../../src/services/alterLiveAnswer.js";

const PHONE = "010-2345-6789";
const original = global.fetch;
afterEach(() => {
  global.fetch = original;
});

const request = { provider: "openai", apiKey: "k", model: "gpt-4o-mini", messages: [{ role: "user", content: `학부모 ${PHONE}` }] };
const chunks = (...parts) => ({
  ok: true,
  body: new Response([...parts.map((content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`), "data: [DONE]\n\n"].join("")).body,
});
const whole = (content) => ({ ok: true, json: async () => ({ choices: [{ message: { content } }] }) });
const refused = (status) => ({ ok: false, status, headers: new Map(), json: async () => ({ error: { message: "no stream" } }), text: async () => "no stream" });
const live = async () => {
  const seen = [];
  const out = await writeLive(request, (event, data) => seen.push([event, data.text]));
  return { out, seen, said: seen.map(([, text]) => text).join("") };
};

test("쓰는 대로 delta로 보내고, 보낸 글은 끝난 답의 앞부분과 같다", async () => {
  global.fetch = jest.fn().mockResolvedValue(chunks("연락처는 [연락", "처1] 이에요. ", "전화해 보세요.", "\n<next>문자 써 줘</next>"));
  const { out, seen, said } = await live();
  expect(seen.every(([event]) => event === "delta")).toBe(true);
  expect(said).toContain("전화해");
  expect(said).not.toMatch(/처1|next/);
  expect(maskSensitiveText(out.text).text.startsWith(said)).toBe(true);
});

test("나눠 받기를 거절하는 모델이면 한 번에 받는다", async () => {
  global.fetch = jest.fn().mockResolvedValueOnce(refused(400)).mockResolvedValue(whole("한 번에 온 답"));
  const { out, seen } = await live();
  expect(out.text).toBe("한 번에 온 답");
  expect(seen).toEqual([]);
});

test("다른 오류는 그대로 던지고 다시 부르지 않는다", async () => {
  global.fetch = jest.fn().mockResolvedValue(refused(401));
  await expect(live()).rejects.toBeTruthy();
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test("받을 화면이 없으면 나눠 받지 않는다", async () => {
  global.fetch = jest.fn().mockResolvedValue(whole("답"));
  expect((await writeLive(request)).text).toBe("답");
  expect(JSON.parse(global.fetch.mock.calls[0][1].body).stream).toBeFalsy();
});

test("글을 쓰다가 넘김 표시로 끝나면 보낸 글을 거둔다: 답은 다른 호출이 새로 쓴다", async () => {
  for (const mark of ["[[에이전트]]", "[[안내: 학부모가 보는 화면]]"]) {
    const seen = [];
    global.fetch = jest.fn().mockResolvedValue(chunks("가정통신문 초안입니다. ", "안녕하세요. ", mark));
    await writeLive(request, (event, data) => seen.push([event, data]));
    expect(seen[0][1].text).toContain("가정통신문");
    expect(seen[seen.length - 1]).toEqual(["delta", { text: "", reset: true }]);
  }
  global.fetch = jest.fn().mockResolvedValue(chunks("행렬은 ", "[[1, 2], [3, 4]] ", "입니다."));
  const seen = [];
  await writeLive(request, (_event, data) => seen.push(data));
  expect(seen.some((data) => data.reset)).toBe(false);
});
