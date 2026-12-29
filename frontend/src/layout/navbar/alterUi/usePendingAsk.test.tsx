import { act, render } from "@testing-library/react";
import { useState } from "react";
import type { TAlterAsk } from "contexts/alterPending";
import usePendingAsk from "./usePendingAsk";

test("앞 대화를 비운 다음에, 한 번만 보낸다", () => {
  const sent: { ask: TAlterAsk; before: string[] }[] = [];
  let hand: (ask: TAlterAsk) => void = () => {};
  const Panel = () => {
    const [ask, setAsk] = useState<TAlterAsk | null>(null);
    const [messages, setMessages] = useState(["앞 대화의 말"]);
    hand = setAsk;
    usePendingAsk({ ask, clear: () => setAsk(null), startNew: () => setMessages([]), run: (one) => sent.push({ ask: one, before: messages }) });
    return null;
  };
  render(<Panel />);
  expect(sent).toEqual([]);
  const ask: TAlterAsk = { text: "일정에 넣어 줘", notice: { type: "post", id: "p1" } };
  act(() => hand(ask));
  expect(sent).toEqual([{ ask, before: [] }]);
});
