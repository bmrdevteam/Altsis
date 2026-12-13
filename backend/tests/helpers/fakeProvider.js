/**
 * 시험용 가짜 AI 제공자(#867, #873 재사용).
 * aiProvider.generateText·generateTextStream 대신 미리 정한 응답을 차례로 돌려주고, 받은 요청을 기록한다.
 *
 * 쓰는 법(jest.mock 팩토리는 바깥 변수를 못 쓰므로 require로 같은 인스턴스를 가져온다):
 *   jest.mock("../../src/services/aiProvider.js", () =>
 *     require("../helpers/fakeProvider.js").mockAiProviderModule());
 *   import { fakeProvider } from "../helpers/fakeProvider.js";
 *   fakeProvider.reset(); fakeProvider.reply("…", { totalTokens: 10 });
 */

const state = { replies: [], calls: [] };

const nextReply = (params) => {
  state.calls.push(params);
  const next = state.replies.shift();
  if (next === undefined) {
    throw new Error(`fakeProvider: 준비한 응답이 없습니다(호출 ${state.calls.length}번째).`);
  }
  if (next instanceof Error) throw next;
  return next;
};

export const fakeProvider = {
  /** 응답 하나를 줄에 넣는다. text는 모델이 낸 글, tokenUsage는 그 호출의 사용량. */
  reply(text, tokenUsage = { promptTokens: 1, candidatesTokens: 1, thoughtsTokens: 0, totalTokens: 2 }) {
    state.replies.push({ text: String(text ?? ""), tokenUsage });
    return this;
  },
  /** 다음 호출에서 던질 오류를 줄에 넣는다. */
  fail(error) {
    state.replies.push(error instanceof Error ? error : new Error(String(error)));
    return this;
  },
  reset() {
    state.replies = [];
    state.calls = [];
  },
  get calls() {
    return state.calls;
  },
  /** n번째 호출(0부터)의 마지막 사용자 메시지 글. 여러 조각(이미지 포함)이면 글 조각만 잇는다. */
  userText(n = 0) {
    const msgs = state.calls[n]?.messages || [];
    const last = [...msgs].reverse().find((m) => m.role === "user");
    const content = last?.content;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      return content.map((p) => (typeof p === "string" ? p : p?.text || "")).join("\n");
    }
    return "";
  },
  /** n번째 호출의 첫 사용자 메시지 글(재시도 호출에서 원래 프롬프트를 볼 때). */
  firstUserText(n = 0) {
    const first = (state.calls[n]?.messages || []).find((m) => m.role === "user");
    const content = first?.content;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      return content.map((p) => (typeof p === "string" ? p : p?.text || "")).join("\n");
    }
    return "";
  },
  pending() {
    return state.replies.length;
  },
};

/** aiProvider.js 모듈 대체본: 진짜 모듈을 그대로 쓰고 생성 함수 두 개만 가짜로 바꾼다. */
export const mockAiProviderModule = () => {
  // eslint-disable-next-line no-undef
  const actual = jest.requireActual("../../src/services/aiProvider.js");
  return {
    ...actual,
    __esModule: true,
    generateText: async (params) => nextReply(params),
    generateTextStream: async (params, onDelta) => {
      const out = nextReply(params);
      if (typeof onDelta === "function" && out.text) onDelta(out.text);
      return out;
    },
  };
};
