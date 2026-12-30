import { renderHook } from "@testing-library/react";
import type { ChatMessage } from "./chatMessage";
import { askingSkill } from "./resolveSendSkill";
import useHandoff, { handoffNow } from "./useHandoff";

const card = (over: Partial<ChatMessage> = {}, more: { label: string; skill?: string }[] = []): ChatMessage =>
  ({
    id: "a-1",
    role: "assistant",
    skill: "document-review",
    content: "'문서 점검' 칩은 있는 글을 점검해요. 에이전트로 이어서 할까요?",
    ask: { id: "handoff-1", question: "에이전트로 이어서 할까요?", options: [...more, { label: "에이전트로" }], allowText: false },
    ...over,
  }) as ChatMessage;

describe("스킬이 못 하는 일을 에이전트로 잇기", () => {
  it("넘김 카드의 답은 거절한 스킬로 되돌아가지 않는다", () => {
    expect(askingSkill(card())).toBeNull();
    expect(askingSkill({ ...card(), ask: { id: "ask-1", question: "주제는요?", options: [{ label: "환경" }] } })).toBe("document-review");
  });

  it("고를 것이 하나뿐인 방금 답만 바로 잇는다", () => {
    expect(handoffNow(card())).toBe("에이전트로");
    expect(handoffNow(card({}, [{ label: "응답", skill: "form-response-draft" }]))).toBe(""); // 이 화면의 다른 스킬도 고를 수 있다
    expect(handoffNow(card({ skill: "chat" }))).toBe(""); // 챗봇을 고른 대화는 묻는다
    expect(handoffNow(card({ id: "665f00000000000000000001" }))).toBe(""); // 다시 연 대화의 옛 카드
    expect(handoffNow(undefined)).toBe("");
  });

  it("작업 표시가 풀린 뒤 한 번만 보낸다", () => {
    const run = jest.fn();
    const last = card();
    const { rerender } = renderHook((props: { isWorking: boolean; last: ChatMessage }) => useHandoff({ ...props, run }), { initialProps: { isWorking: true, last } });
    expect(run).not.toHaveBeenCalled();
    rerender({ isWorking: false, last });
    rerender({ isWorking: false, last: { ...last } });
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith("에이전트로", last);
  });
});
