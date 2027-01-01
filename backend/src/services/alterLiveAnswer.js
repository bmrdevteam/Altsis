/**
 * 챗봇 답을 쓰는 대로 화면에 보내며 받는다(이벤트 delta).
 *
 * 한 번 써서 그대로 답이 되는 턴만 여기로 온다. 에이전트는 두 벌을 써서 나은 쪽을 고르고(runners/chat/pickBest.js) 초안은 칸으로 나뉜
 * 자료로 오므로, 쓰는 중에 보이면 글이 통째로 바뀐다.
 */
import { generateText, generateTextStream } from "./aiProvider.js";
import { createLiveText } from "../alter/core/liveText.js";
import { maskSensitiveText } from "../alter/core/safety.js";
import { asksForAgent } from "./alterChatBoundary.js";
import { askedGuides } from "./alterChatGuide.js";

/** 넘김·안내 찾기 표시(alterChatBoundary.js)의 앞머리. 표시는 답 글이 아니라 보이지 않는다. */
const MARK_START = "[[";

/** 나눠 받기만 거절하는 모델이 있다(확인하지 않은 조직의 OpenAI 추론 모델은 400). 그때는 한 번에 받는다. */
const REFUSES_STREAM = new Set([400, 404]);

/**
 * @param {object} request generateText와 같은 요청
 * @param {(event: string, data: object) => void} [onEvent] 없으면(보드 채팅) 한 번에 받는다
 */
export const writeLive = async (request, onEvent) => {
  if (typeof onEvent !== "function") return generateText(request);
  let restore = (text) => text;
  const live = createLiveText({
    send: (text) => onEvent("delta", { text }),
    clean: (text) => maskSensitiveText(restore(text)).text,
    stopAt: MARK_START,
  });
  try {
    const out = await generateTextStream(request, (chunk, show) => {
      restore = show || restore;
      live.push(chunk);
    });
    // 글을 쓰다가 넘김 표시로 끝난 답은 버리고 다른 호출이 새로 쓴다. 보낸 글을 그때까지 두면 남의 답처럼 보이다 통째로 바뀐다.
    if (live.sent() && (asksForAgent(out?.text) || askedGuides(out?.text))) onEvent("delta", { text: "", reset: true });
    return out;
  } catch (err) {
    if (live.sent() || !REFUSES_STREAM.has(Number(err?.status))) throw err;
    return generateText(request);
  }
};
