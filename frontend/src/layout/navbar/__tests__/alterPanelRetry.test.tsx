/** 답이 실패하거나 끊긴 뒤: 「다시 시도」는 같은 대화를 잇고(#746), 끊긴 턴은 한 번만 저절로 다시 보낸다(#736·#902). */
import { act, fireEvent, screen } from "@testing-library/react";
import { flush, jsonResponse, renderAlterPanel, sendMessage, sse, sseResponse, sseStream, turnRequests } from "../alterUi/testing/alterPanelHarness";

const ASK = "첫 수업 활동 추천해 줘";

/** 대화에 남은 내 말풍선. 머리 제목도 같은 글이라 뺀다. */
const asked = () => screen.getAllByText(ASK, { ignore: "h3" });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

test("서버가 실패한 뒤 「다시 시도」는 새 대화를 만들지 않고 같은 대화로 보낸다", async () => {
  const { fetch } = renderAlterPanel();
  await flush();
  fetch.queue("POST", "/alter", [
    () => sseResponse(sse("conversation", { conversationId: "conv-3" }), sse("error", { message: "AI_FAILED", conversationId: "conv-3" })),
    () => sseResponse(sse("done", { message: "두 번째에 온 답이에요.", conversationId: "conv-3" })),
  ]);
  await sendMessage(ASK);
  const retry = await screen.findByRole("button", { name: "다시 시도" });
  await act(async () => {
    fireEvent.click(retry);
  });
  expect(await screen.findByText("두 번째에 온 답이에요.")).toBeInTheDocument();
  const [first, second] = turnRequests(fetch);
  expect(first.body.conversationId || null).toBeNull();
  expect(second.body).toMatchObject({ message: ASK, conversationId: "conv-3" });
  expect(asked()).toHaveLength(1);
});

const cutTurns = async (count: number) => {
  const { fetch } = renderAlterPanel();
  await flush();
  const streams = Array.from({ length: count }, () => sseStream());
  fetch.queue("POST", "/alter", [...streams.map((stream) => () => stream.response), () => sseResponse(sse("done", { message: "다시 보내 받은 답이에요.", conversationId: "conv-4" }))]);
  fetch.on("GET", "/alter/conversations/conv-4/messages", () => jsonResponse({ status: "error", messages: [{ role: "user", content: ASK }] }));
  await sendMessage(ASK);
  for (const stream of streams) {
    await act(async () => {
      stream.push(sse("conversation", { conversationId: "conv-4" }));
      stream.cut();
    });
    await flush();
  }
  return fetch;
};

test("서버가 답 없이 끝난 끊긴 턴은 챗봇도 저절로 다시 보낸다", async () => {
  const fetch = await cutTurns(1);
  expect(await screen.findByText("다시 보내 받은 답이에요.", {}, { timeout: 4000 })).toBeInTheDocument();
  expect(turnRequests(fetch)).toHaveLength(2);
  expect(turnRequests(fetch)[1].body).toMatchObject({ message: ASK, conversationId: "conv-4" });
  expect(asked()).toHaveLength(1);
});

test("다시 보낸 턴도 끊기면 더 보내지 않고 「다시 시도」를 보인다", async () => {
  const fetch = await cutTurns(2);
  expect(await screen.findByRole("button", { name: "다시 시도" }, { timeout: 4000 })).toBeInTheDocument();
  expect(turnRequests(fetch)).toHaveLength(2);
});
