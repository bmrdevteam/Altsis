/**
 * 답을 만드는 동안의 화면: 지금 하는 일 한 줄, 써지는 대로 이어 나오는 글, 멈춘 자리.
 * 서버는 alterPanelHarness의 fetch 대역이 대신한다.
 */
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { flush, jsonResponse, renderAlterPanel, sendMessage, sse, sseResponse, sseStream, turnRequests } from "../alterUi/testing/alterPanelHarness";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

const start = async () => {
  const { fetch } = renderAlterPanel();
  await flush();
  const stream = sseStream();
  fetch.queue("POST", "/alter", [() => stream.response, () => sseResponse(sse("done", { message: "다음 답이에요." }))]);
  await sendMessage("첫 수업 활동 추천해 줘");
  const push = (...events: [string, unknown][]) =>
    act(async () => {
      events.forEach(([event, data]) => stream.push(sse(event, data)));
    });
  return { fetch, stream, push };
};

test("보내자마자 생각하는 중이 보이고, 글이 써지는 대로 나오고, 다 온 답이 그 자리를 잇는다", async () => {
  const { stream, push } = await start();
  expect(screen.getByText("생각하는 중…")).toBeInTheDocument();
  await push(["delta", { text: "준비물이 없는 활동으로" }], ["delta", { text: " 골랐어요." }]);
  expect(await screen.findByText("준비물이 없는 활동으로 골랐어요.")).toBeInTheDocument();
  expect(screen.queryByText("생각하는 중…")).not.toBeInTheDocument();
  // 쓰는 동안에는 답의 단추가 없다
  expect(screen.queryByRole("button", { name: "다시" })).not.toBeInTheDocument();

  await push(["done", { message: "준비물이 없는 활동으로 골랐어요. 줄 세우기예요.", conversationId: "conv-1" }]);
  await act(async () => stream.end());
  expect(await screen.findByText("준비물이 없는 활동으로 골랐어요. 줄 세우기예요.")).toBeInTheDocument();
  expect(screen.getAllByTestId("markdown")).toHaveLength(1);
  expect(await screen.findByRole("button", { name: "다시" })).toBeInTheDocument();
});

test("한꺼번에 온 답은 짧게 펼친 뒤 단추를 보인다", async () => {
  const { stream, push } = await start();
  const answer = "내일은 수업이 두 개예요. ".repeat(12).trim();
  await push(["done", { message: answer, conversationId: "conv-1" }]);
  await act(async () => stream.end());
  expect(screen.queryByRole("button", { name: "다시" })).not.toBeInTheDocument();
  // 다 펼치면 그 말풍선이 다 쓴 답으로 바뀐다. 찾은 것을 붙들고 있다가 확인하면 그 사이에 빠져 있을 수 있어, 찾는 순간에 확인한다.
  await waitFor(() => expect(screen.getByText(answer)).toBeInTheDocument(), { timeout: 2000 });
  expect(await screen.findByRole("button", { name: "다시" })).toBeInTheDocument();
});

test("쓰는 중에 멈추면 쓴 데까지 남고, 다음 말에 그 글도 함께 간다", async () => {
  const { fetch, push } = await start();
  await push(["delta", { text: "첫째는 줄 세우기예요. **둘째는" }]);
  await screen.findByText("첫째는 줄 세우기예요.");
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "멈추기" }));
  });
  expect(await screen.findByText("생성을 중단했습니다.")).toBeInTheDocument();
  expect(screen.getByText("첫째는 줄 세우기예요.")).toBeInTheDocument();
  await sendMessage("그걸로 자세히");
  await screen.findByText("다음 답이에요.");
  const { history } = turnRequests(fetch)[1].body;
  expect(history).toContainEqual(expect.objectContaining({ role: "assistant", content: expect.stringContaining("첫째는 줄 세우기예요.") }));
});

test("쓰는 중에 연결이 끊기면 쓰던 글을 두고, 저장된 답을 찾으면 바꾼다", async () => {
  const { fetch, stream, push } = await start();
  fetch.on("GET", "/alter/conversations/conv-7/messages", () => jsonResponse({ status: "done", messages: [{ role: "user", content: "첫 수업 활동 추천해 줘" }, { role: "assistant", content: "다 쓴 답이에요." }] }));
  await push(["conversation", { conversationId: "conv-7" }], ["delta", { text: "쓰던 답이에요." }]);
  await screen.findByText("쓰던 답이에요.");
  await act(async () => stream.cut());
  expect(await screen.findByText("다 쓴 답이에요.", {}, { timeout: 4000 })).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByText("쓰던 답이에요.")).not.toBeInTheDocument());
});
