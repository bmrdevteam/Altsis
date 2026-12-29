/**
 * AlterPanel 주요 흐름 회귀 시험(#876). 화면을 그리고 사용자가 하는 대로 눌러 본다.
 * 서버는 alterPanelHarness의 fetch 대역(SSE 포함)이 대신한다.
 */
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { guardImeEnter } from "utils/imeEnter";
import {
  composer,
  flush,
  gatewayResponse,
  jsonResponse,
  mockPanelEnv,
  renderAlterPanel,
  sendMessage,
  sse,
  sseResponse,
  sseStream,
  turnRequests,
} from "../alterUi/testing/alterPanelHarness";

afterEach(() => {
  jest.useRealTimers();
});

describe("AlterPanel 보내기와 SSE", () => {
  test("보낸 말이 요청에 실리고, 진행 단계와 답이 차례로 보이며, 대화 id를 기억한다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    const stream = sseStream();
    fetch.on("POST", "/alter", () => stream.response);

    await sendMessage("오늘 할 일 정리해 줘");
    // 말풍선과 머리 제목 둘 다 첫 요청으로 보인다.
    expect(screen.getAllByText("오늘 할 일 정리해 줘").length).toBeGreaterThanOrEqual(2);
    const [turn] = turnRequests(fetch);
    expect(turn.body).toMatchObject({ message: "오늘 할 일 정리해 줘", season: "season-1", persist: true });
    expect(screen.getByRole("button", { name: "멈추기" })).toBeInTheDocument();

    await act(async () => {
      stream.push(sse("conversation", { conversationId: "conv-1" }));
      stream.push(sse("step", { message: "일정을 확인하고 있습니다..." }));
    });
    expect(await screen.findByText(/일정을 확인하고 있습니다/)).toBeInTheDocument();

    await act(async () => {
      stream.push(sse("done", { message: "오늘은 회의 1건이 있습니다.", conversationId: "conv-1" }));
      stream.end();
    });
    expect(await screen.findByText("오늘은 회의 1건이 있습니다.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "멈추기" })).not.toBeInTheDocument());
    expect(fetch.calls).toContainEqual(
      expect.objectContaining({ method: "PUT", path: "/alter/conversations/active", body: expect.objectContaining({ conversationId: "conv-1" }) })
    );
  });

  test("답과 함께 온 추천 글이 빈 입력 칸에 보이고, 방향키로 넣어 보낸다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    const stream = sseStream();
    fetch.queue("POST", "/alter", [
      () => stream.response,
      () => sseResponse(sse("done", { message: "다음 주는 비어 있습니다.", conversationId: "conv-1" })),
    ]);
    await sendMessage("이번 주 일정 알려 줘");
    // 답을 받는 동안에도 입력 칸은 열려 있고(커서가 빠지지 않게) 추천은 없다.
    expect(composer()).toBeEnabled();
    expect(composer()).not.toHaveAttribute("placeholder");
    await act(async () => {
      stream.push(sse("done", { message: "이번 주는 회의 1건입니다.", conversationId: "conv-1", nextAsk: "다음 주 일정도 보여 줘" }));
      stream.end();
    });
    await waitFor(() => expect(composer()).toHaveAttribute("placeholder", "다음 주 일정도 보여 줘"));
    await act(async () => {
      fireEvent.keyDown(composer(), { key: "ArrowRight" });
    });
    expect(composer()).toHaveValue("다음 주 일정도 보여 줘");
    expect(turnRequests(fetch)).toHaveLength(1);
    await act(async () => {
      fireEvent.keyDown(composer(), { key: "Enter" });
    });
    expect(await screen.findByText("다음 주는 비어 있습니다.")).toBeInTheDocument();
    expect(turnRequests(fetch)[1].body.message).toBe("다음 주 일정도 보여 줘");
    // 추천이 없는 답이면 아무것도 보이지 않는다.
    expect(composer()).not.toHaveAttribute("placeholder");
  });

  test("SSE 오류 이벤트는 실패로 보이고 다시 시도로 같은 말을 다시 보낸다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    fetch.queue("POST", "/alter", [
      () => sseResponse(sse("error", { code: "AI_TIMEOUT" })),
      () => sseResponse(sse("done", { message: "다시 보내 받은 답" })),
    ]);
    await sendMessage("주간 보고 써 줘");
    expect(await screen.findByText(/응답 시간이 초과되었습니다/)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /다시 시도/ }));
    });
    expect(await screen.findByText("다시 보내 받은 답")).toBeInTheDocument();
    expect(turnRequests(fetch).map((call) => call.body.message)).toEqual(["주간 보고 써 줘", "주간 보고 써 줘"]);
  });

  test("앞단이 503을 주면 조용히 기다렸다가 다시 보내고 그 답을 보인다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    jest.useFakeTimers();
    fetch.queue("POST", "/alter", [() => gatewayResponse(503), () => sseResponse(sse("done", { message: "재시작 뒤 답" }))]);
    await sendMessage("안녕");
    await waitFor(() => expect(turnRequests(fetch)).toHaveLength(1));
    // 첫 번째 다시 보내기는 단계 칩을 띄우지 않는다(#1238).
    expect(screen.queryByText(/다시 보냅니다/)).not.toBeInTheDocument();
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    jest.useRealTimers();
    expect(await screen.findByText("재시작 뒤 답")).toBeInTheDocument();
    expect(turnRequests(fetch)).toHaveLength(2);
  });

  test("멈추기를 누르면 받던 답을 멈추고 중단했다고 보인다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    const stream = sseStream();
    fetch.on("POST", "/alter", () => stream.response);
    await sendMessage("긴 문서 써 줘");
    await act(async () => {
      stream.push(sse("step", { message: "쓰는 중..." }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "멈추기" }));
    });
    expect(await screen.findByText("생성을 중단했습니다.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "멈추기" })).not.toBeInTheDocument();
  });

  test("연결이 끊기면 저장된 답을 찾아 보이고 같은 말을 다시 보내지 않는다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    const stream = sseStream();
    fetch.on("POST", "/alter", () => stream.response);
    fetch.on("GET", "/alter/conversations/conv-9/messages", () =>
      jsonResponse({
        status: "done",
        messages: [
          { role: "user", content: "출결 요약해 줘" },
          { role: "assistant", content: "저장된 출결 요약입니다." },
        ],
      })
    );
    await sendMessage("출결 요약해 줘");
    await act(async () => {
      stream.push(sse("conversation", { conversationId: "conv-9" }));
    });
    await act(async () => {
      stream.cut();
    });
    expect(await screen.findByText("저장된 출결 요약입니다.", {}, { timeout: 4000 })).toBeInTheDocument();
    expect(turnRequests(fetch)).toHaveLength(1);
  });
});

describe("AlterPanel 말풍선의 기능 단추", () => {
  test("「다시」는 마지막 답에만 있고 같은 말을 한 번 더 보낸다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    fetch.queue("POST", "/alter", [
      () => sseResponse(sse("done", { message: "첫 답입니다." })),
      () => sseResponse(sse("done", { message: "둘째 답입니다." })),
    ]);
    await sendMessage("오늘 일정 알려 줘");
    expect(await screen.findByText("첫 답입니다.")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "다시" }));
    });
    expect(await screen.findByText("둘째 답입니다.")).toBeInTheDocument();
    expect(turnRequests(fetch).map((call) => call.body.message)).toEqual(["오늘 일정 알려 줘", "오늘 일정 알려 줘"]);
    expect(screen.getAllByRole("button", { name: "다시" })).toHaveLength(1);
  });

  test("「고치기」는 보낸 말을 입력란에 넣고, 쓰던 글은 지우지 않는다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    fetch.on("POST", "/alter", () => sseResponse(sse("done", { message: "네." })));
    await sendMessage("명단 보여 줘");
    await screen.findByText("네.");
    fireEvent.click(screen.getByRole("button", { name: "고치기" }));
    expect(composer()).toHaveValue("명단 보여 줘");
    fireEvent.change(composer(), { target: { value: "2반" } });
    fireEvent.click(screen.getByRole("button", { name: "고치기" }));
    expect(composer()).toHaveValue("2반\n명단 보여 줘");
    expect(turnRequests(fetch)).toHaveLength(1);
  });
});

describe("AlterPanel 되묻기 카드", () => {
  test("선택지를 누르면 그 말로 다음 턴을 보내고 카드는 더 고를 수 없다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    fetch.queue("POST", "/alter", [
      () =>
        sseResponse(
          sse("done", {
            message: "어느 반 학생인가요?",
            ask: { question: "어느 반 학생인가요?", options: [{ label: "1반" }, { label: "2반" }] },
          })
        ),
      () => sseResponse(sse("done", { message: "1반 명단입니다." })),
    ]);
    await sendMessage("학생 명단 보여 줘");
    const option = await screen.findByRole("button", { name: "1반" });
    await act(async () => {
      fireEvent.click(option);
    });
    expect(await screen.findByText("1반 명단입니다.")).toBeInTheDocument();
    expect(turnRequests(fetch).map((call) => call.body.message)).toEqual(["학생 명단 보여 줘", "1반"]);
    expect(screen.queryByRole("button", { name: "2반" })).toBeNull();
  });
});

describe("AlterPanel 되묻는 카드와 입력란", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  const turn = async (ask: Record<string, unknown>) => {
    const { fetch } = renderAlterPanel();
    await flush();
    fetch.queue("POST", "/alter", [() => sseResponse(sse("done", { message: "골라 주세요.", ask })), () => sseResponse(sse("done", { message: "알겠습니다." }))]);
    await sendMessage("명단 보여 줘");
    return fetch;
  };
  const click = async (name: string | RegExp) => {
    const button = await screen.findByRole("button", { name });
    await act(async () => {
      fireEvent.click(button);
    });
  };
  test("입력란에 말을 쓰고 카드 단추를 누르면 함께 가고 입력란이 빈다", async () => {
    const fetch = await turn({ question: "어느 반인가요?", options: [{ label: "1반" }, { label: "2반" }] });
    await screen.findByRole("button", { name: "1반" });
    fireEvent.change(composer(), { target: { value: "번호순으로" } });
    await click("1반");
    expect(await screen.findByText("알겠습니다.")).toBeInTheDocument();
    expect(turnRequests(fetch)[1].body.message).toBe("1반 — 번호순으로");
    expect(composer()).toHaveValue("");
  });
  test("여럿을 고르고 입력란에서 보내면 고른 것과 쓴 말이 함께 간다", async () => {
    const fetch = await turn({ question: "어느 반인가요?", multiple: true, options: [{ label: "1반" }, { label: "2반" }, { label: "3반" }] });
    await click("1반");
    await click("3반");
    fireEvent.change(composer(), { target: { value: "번호순으로" } });
    await act(async () => {
      fireEvent.keyDown(composer(), { key: "Enter", keyCode: 13 });
    });
    expect(await screen.findByText("알겠습니다.")).toBeInTheDocument();
    expect(turnRequests(fetch)[1].body.message).toBe("1반, 3반 — 번호순으로");
  });
});

describe("AlterPanel 발표 스킬", () => {
  // 앞 시험이 기억한 대화를 다시 열지 않고 새 대화로 시작한다
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  const deckPage = () => ({ pageType: "deck", label: "발표", boardId: "b1", suggestedSkills: ["deck-draft", "chat"], applyDeckDraft: jest.fn(), getReviewDocument: () => ({ title: "", content: "" }) });
  const ASK = "쓸 사실이 더 필요해요.\n- 듣는 대상\n알려 주시면 바로 초안을 만들게요.";
  const asks = () => sseResponse(sse("done", { message: ASK, skill: "deck-draft", ask: { question: ASK, options: [{ label: "견본으로 먼저 써 줘" }], allowText: true } }));
  const press = async (name: string) => {
    const button = await screen.findByRole("button", { name });
    await act(async () => {
      fireEvent.click(button);
    });
  };
  const sent = (fetch: ReturnType<typeof renderAlterPanel>["fetch"]) => turnRequests(fetch).map(({ body }) => [body.skill, body.message]);

  test("한글을 조합하다 Enter를 눌러도 쓴 말 전체가 바로 스킬로 간다. 설정 카드를 한 번 더 누르지 않는다", async () => {
    const release = guardImeEnter();
    const { fetch } = renderAlterPanel({ pageContext: deckPage() });
    await flush();
    fetch.on("POST", "/alter", () => sseResponse(sse("done", { message: "만들었습니다.", skill: "deck-draft" })));
    const box = composer();
    fireEvent.change(box, { target: { value: "광합성 발표 자료" } });
    // 크롬이 알리는 차례: 조합 중 Enter → 조합 끝 → Enter
    fireEvent.keyDown(box, { key: "Enter", keyCode: 229, isComposing: true });
    fireEvent.compositionEnd(box, { data: "료" });
    expect(sent(fetch)).toEqual([]);
    await act(async () => {
      fireEvent.keyDown(box, { key: "Enter", keyCode: 13 });
    });
    expect(sent(fetch)).toEqual([["deck-draft", "광합성 발표 자료"]]);
    release();
  });

  test("되물음에 답하면 카드에서든 입력창에서든 발표 스킬이 이어받는다", async () => {
    for (const answer of ["card", "composer"]) {
      const { fetch, unmount } = renderAlterPanel({ pageContext: deckPage() });
      await flush();
      fetch.queue("POST", "/alter", [asks, () => sseResponse(sse("done", { message: "만들었습니다.", skill: "deck-draft" }))]);
      await sendMessage("발표 하나 만들어 줘");
      if (answer === "card") await press("견본으로 먼저 써 줘");
      else {
        fireEvent.change(composer(), { target: { value: "중학교 3학년" } });
        await act(async () => {
          fireEvent.keyDown(composer(), { key: "Enter", keyCode: 13 });
        });
      }
      expect(await screen.findByText("만들었습니다.")).toBeInTheDocument();
      expect(sent(fetch)).toEqual([
        ["deck-draft", "발표 하나 만들어 줘"],
        ["deck-draft", answer === "card" ? "견본으로 먼저 써 줘" : "중학교 3학년"],
      ]);
      unmount();
    }
  });

  test("발표 화면의 에이전트 턴에도 열린 발표를 싣는다", async () => {
    const { fetch } = renderAlterPanel({ pageContext: { ...deckPage(), suggestedSkills: ["agent"] } });
    await flush();
    fetch.on("POST", "/alter", () => sseResponse(sse("done", { message: "네" })));
    await sendMessage("광합성 발표 만들어 줘");
    expect(turnRequests(fetch)[0].body).toMatchObject({ skill: "agent", context: { pageType: "deck", deckOpen: true, deckMode: "layout" } });
  });

  test("다른 화면에서 에이전트가 만든 발표는 보드를 고르면 새 글에 채운다", async () => {
    const draft = { kind: "deck", mode: "layout", title: "광합성", look: {}, pages: [{ layout: "cover", title: "광합성" }] };
    const { fetch, changePage } = renderAlterPanel();
    mockPanelEnv.api.BoardAPI.RBoards.mockResolvedValue({ boards: [{ _id: "b1", name: "나의 보드" }, { _id: "b2", name: "과학" }] });
    await flush();
    fetch.on("POST", "/alter", () => sseResponse(sse("done", { message: "발표를 만들었습니다.", skill: "agent", draft })));
    await sendMessage("나의 보드에 광합성 발표 만들어 줘");
    await press("새 글로 이동해 채우기");
    expect(mockPanelEnv.navigate).toHaveBeenCalledWith("/boards/b1/create", { state: { importedMode: "slides" } });

    const applyDeckDraft = jest.fn(async () => ({ count: 1, plain: 0, undo: () => true }));
    await act(async () => changePage({ ...deckPage(), applyDeckDraft }));
    await waitFor(() => expect(applyDeckDraft).toHaveBeenCalledTimes(1));
    expect(applyDeckDraft).toHaveBeenCalledWith(expect.objectContaining({ title: "광합성" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "새 글로 이동해 채우기" })).not.toBeInTheDocument());
  });
});

describe("AlterPanel 학생 모드", () => {
  test("학생은 에이전트 대화로만 보낸다", async () => {
    const { fetch } = renderAlterPanel({ role: "student" });
    await flush();
    fetch.on("POST", "/alter", () => sseResponse(sse("done", { message: "내 일정입니다." })));
    await sendMessage("내 일정 알려 줘");
    expect(await screen.findByText("내 일정입니다.")).toBeInTheDocument();
    expect(turnRequests(fetch)[0].body.skill).toBe("agent");
  });
});

const cardTurn = (extra: Record<string, unknown> = {}) =>
  sseResponse(
    sse("done", {
      message: "세특 초안을 만들까요?",
      conversationId: "conv-c",
      confirmation: { id: "card-1", stage: "before_proceed", title: "세특 초안", ...extra },
    })
  );

describe("AlterPanel 확인 카드", () => {
  test("진행을 누르면 카드 결과로 답이 바뀌고 카드 버튼은 사라진다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    fetch.on("POST", "/alter", () => cardTurn());
    fetch.on("POST", "/alter/confirmations/card-1", () => jsonResponse({ message: "세특 초안을 만들었어요." }));
    await sendMessage("세특 써 줘");
    const proceed = await screen.findByRole("button", { name: "세특 초안 진행" });
    await act(async () => {
      fireEvent.click(proceed);
    });
    expect(await screen.findByText("세특 초안을 만들었어요.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "세특 초안 진행" })).not.toBeInTheDocument();
    expect(fetch.calls).toContainEqual(
      expect.objectContaining({
        method: "POST",
        path: "/alter/confirmations/card-1",
        body: { action: "proceed", seasonId: "season-1" },
      })
    );
  });

  test("취소를 누르면 취소했다고 남고 더 누를 수 없다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    fetch.on("POST", "/alter", () => cardTurn());
    fetch.on("POST", "/alter/confirmations/card-1", () => jsonResponse({ cancelled: true }));
    await sendMessage("세특 써 줘");
    await screen.findByRole("button", { name: "세특 초안 진행" });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "취소" }));
    });
    expect(await screen.findByText("취소했어요.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "세특 초안 진행" })).not.toBeInTheDocument();
    expect(fetch.calls.filter((c) => c.path === "/alter/confirmations/card-1").map((c) => c.body.action)).toEqual(["cancel"]);
  });

  test("서버가 거절하면 카드 안에 이유를 보이고 다시 누를 수 있다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    fetch.on("POST", "/alter", () => cardTurn());
    fetch.queue("POST", "/alter/confirmations/card-1", [
      () => jsonResponse({ message: "권한이 없어 진행하지 못했어요." }, 403),
      () => jsonResponse({ message: "두 번째에 만들었어요." }),
    ]);
    await sendMessage("세특 써 줘");
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "세특 초안 진행" }));
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("권한이 없어 진행하지 못했어요.");
    const again = screen.getByRole("button", { name: "세특 초안 진행" });
    expect(again).toBeEnabled();
    await act(async () => {
      fireEvent.click(again);
    });
    expect(await screen.findByText("두 번째에 만들었어요.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("진행 뒤 남은 단계가 있으면 카드 id를 실어 다음 턴을 이어 보낸다(#866)", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    fetch.queue("POST", "/alter", [() => cardTurn(), () => sseResponse(sse("done", { message: "남은 단계도 마쳤어요." }))]);
    fetch.on("POST", "/alter/confirmations/card-1", () =>
      jsonResponse({
        message: "첫 단계를 마쳤어요.",
        plan: {
          id: "plan-1",
          cardId: "card-1",
          state: "open",
          steps: [
            { n: 1, purpose: "초안 만들기", status: "done" },
            { n: 2, purpose: "보드에 올리기", status: "pending" },
          ],
          lines: [],
        },
      })
    );
    await sendMessage("세특 쓰고 올려 줘");
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "세특 초안 진행" }));
    });
    expect(await screen.findByText("남은 단계도 마쳤어요.")).toBeInTheDocument();
    const turns = turnRequests(fetch);
    expect(turns).toHaveLength(2);
    expect(turns[1].body).toMatchObject({ message: "남은 단계 이어 하기 2/2: 보드에 올리기", resume: { cardId: "card-1" } });
  });
});
