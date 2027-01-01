/**
 * AlterPanel 대화 목록·첨부·초안 반영 흐름 시험(#876 2차). 화면을 그리고 사용자가 하는 대로 눌러 본다.
 */
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import {
  FakeFetch,
  flush,
  jsonResponse,
  renderAlterPanel,
  sendMessage,
  sse,
  sseResponse,
  turnRequests,
} from "../alterUi/testing/alterPanelHarness";

const conversations = [
  { _id: "conv-a", title: "주간 보고", lastSkill: "agent", lastMessageAt: "2026-12-13T01:00:00.000Z" },
  { _id: "conv-b", title: "출결 정리", lastSkill: "agent", lastMessageAt: "2026-12-12T01:00:00.000Z" },
];

const storedMessages: Record<string, { role: string; content: string }[]> = {
  "conv-a": [
    { role: "user", content: "주간 보고 써 줘" },
    { role: "assistant", content: "이번 주 보고 초안입니다." },
  ],
  "conv-b": [
    { role: "user", content: "출결 정리해 줘" },
    { role: "assistant", content: "결석 2명, 지각 1명입니다." },
  ],
};

const serveHistory = (fetch: FakeFetch) => {
  fetch.on("GET", "/alter/conversations", () => jsonResponse({ conversations, hasMore: false }));
  fetch.on("GET", /^\/alter\/conversations\/conv-[ab]\/messages/, ({ path }) =>
    jsonResponse({ messages: storedMessages[path.split("/")[3]] })
  );
};

const openList = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "목록으로" }));
  });
  await screen.findByText("주간 보고");
};

const openRow = async (title: string) => {
  await act(async () => {
    fireEvent.click(screen.getByText(title));
  });
};

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("AlterPanel 대화 목록", () => {
  test("목록에서 대화를 열면 저장된 말이 보이고 그 대화를 기억한다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    serveHistory(fetch);
    await openList();
    expect(screen.getByText("출결 정리")).toBeInTheDocument();
    await openRow("주간 보고");
    expect(await screen.findByText("이번 주 보고 초안입니다.")).toBeInTheDocument();
    expect(screen.getByText("주간 보고 써 줘")).toBeInTheDocument();
    expect(fetch.calls).toContainEqual(
      expect.objectContaining({ method: "PUT", path: "/alter/conversations/active", body: expect.objectContaining({ conversationId: "conv-a" }) })
    );
  });

  test("다른 대화로 옮기면 앞 대화의 말은 사라지고 새 대화에서 이어 보낸다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    serveHistory(fetch);
    fetch.on("POST", "/alter", () => sseResponse(sse("done", { message: "지각생 명단입니다.", conversationId: "conv-b" })));
    await openList();
    await openRow("주간 보고");
    await screen.findByText("이번 주 보고 초안입니다.");
    await openList();
    await openRow("출결 정리");
    expect(await screen.findByText("결석 2명, 지각 1명입니다.")).toBeInTheDocument();
    expect(screen.queryByText("이번 주 보고 초안입니다.")).not.toBeInTheDocument();

    await sendMessage("지각한 학생만 보여 줘");
    expect(await screen.findByText("지각생 명단입니다.")).toBeInTheDocument();
    const [turn] = turnRequests(fetch);
    expect(turn.body.history.map((h: { content: string }) => h.content)).toEqual(["출결 정리해 줘", "결석 2명, 지각 1명입니다."]);
  });

  test("「새 대화」는 목록 위에 있고, 덜 불러온 목록은 수를 전체처럼 적지 않는다", async () => {
    let hasMore = true;
    const { fetch } = renderAlterPanel();
    await flush();
    fetch.on("GET", "/alter/conversations", () => jsonResponse({ conversations, hasMore }));
    await openList();
    const start = screen.getByRole("button", { name: "새 대화" });
    expect(start.compareDocumentPosition(screen.getByText("주간 보고")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("tab", { name: "전체" })).toBeInTheDocument();
    hasMore = false;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "이전 대화 더 보기" }));
    });
    expect(await screen.findByRole("tab", { name: "전체 2" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "이전 대화 더 보기" })).toBeNull();
  });

  test("삭제는 패널 안 확인창으로 한 번 묻고, 확인하면 서버에서 지우고 목록에서 뺀다(#795 #1343)", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    serveHistory(fetch);
    fetch.on("DELETE", "/alter/conversations/conv-a", () => jsonResponse({ ok: true }));
    // 브라우저 대화상자는 쓰지 않는다: 막혀 있으면 말없이 false라 아무 일도 안 일어났다(#1343).
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    await openList();

    const pressDelete = async (answer: "취소" | "삭제") => {
      fireEvent.click(screen.getAllByRole("button", { name: "메뉴" })[0]);
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "삭제" }));
      });
      const dialog = screen.getByRole("alertdialog");
      expect(dialog).toHaveTextContent("「주간 보고」 대화를 삭제할까요?");
      await act(async () => {
        fireEvent.click(within(dialog).getByRole("button", { name: answer }));
      });
    };
    await pressDelete("취소");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(fetch.calls.filter((c) => c.method === "DELETE")).toHaveLength(0);
    expect(screen.getByText("주간 보고")).toBeInTheDocument();

    await pressDelete("삭제");
    expect(confirm).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText("주간 보고")).not.toBeInTheDocument());
    expect(fetch.calls.filter((c) => c.method === "DELETE").map((c) => c.path)).toEqual(["/alter/conversations/conv-a"]);
    expect(screen.getByText("출결 정리")).toBeInTheDocument();
  });

  test("이름 변경은 새 이름을 서버에 보내고 목록에 바로 보인다", async () => {
    const { fetch } = renderAlterPanel();
    await flush();
    serveHistory(fetch);
    fetch.on("PATCH", "/alter/conversations/conv-a", ({ body }) =>
      jsonResponse({ conversation: { ...conversations[0], title: body.title } })
    );
    await openList();
    fireEvent.click(screen.getAllByRole("button", { name: "메뉴" })[0]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "이름 변경" }));
    });
    const input = screen.getByRole("textbox", { name: "대화 이름" });
    fireEvent.change(input, { target: { value: "  12월 둘째 주   보고 " } });
    await act(async () => {
      fireEvent.keyDown(input, { key: "Enter" });
    });
    expect(await screen.findByText("12월 둘째 주 보고")).toBeInTheDocument();
    expect(fetch.calls).toContainEqual(
      expect.objectContaining({ method: "PATCH", path: "/alter/conversations/conv-a", body: { title: "12월 둘째 주 보고" } })
    );
    expect(screen.queryByText("주간 보고")).not.toBeInTheDocument();
  });
});

const attachFile = async (container: HTMLElement, file: File) => {
  const input = container.querySelector('input[type="file"][accept*=".pdf"]') as HTMLInputElement;
  await act(async () => {
    fireEvent.change(input, { target: { files: [file] } });
  });
};

describe("AlterPanel 첨부", () => {
  test("올린 파일은 입력창에 보이고 보낼 때 문맥에 실린다", async () => {
    const { fetch, container } = renderAlterPanel();
    await flush();
    fetch.on("POST", "/alter/attachment", () =>
      jsonResponse({ attachment: { kind: "text", name: "회의록.txt", key: "att-key-1", text: "회의 내용" } })
    );
    fetch.on("POST", "/alter", () => sseResponse(sse("done", { message: "회의록을 요약했습니다." })));
    await attachFile(container, new File(["회의 내용"], "회의록.txt", { type: "text/plain" }));
    expect(await screen.findByRole("button", { name: "회의록.txt 제거" })).toBeInTheDocument();
    const upload = fetch.calls.find((c) => c.path.startsWith("/alter/attachment"));
    expect(upload?.path).toBe("/alter/attachment?season=season-1");

    await sendMessage("이 회의록 요약해 줘");
    expect(await screen.findByText("회의록을 요약했습니다.")).toBeInTheDocument();
    const [turn] = turnRequests(fetch);
    expect(turn.body.context.attachments).toEqual([
      expect.objectContaining({ kind: "text", name: "회의록.txt", key: "att-key-1" }),
    ]);
    expect(turn.body.context.sourceText).toContain("회의 내용");
  });

  test("올리기에 실패하면 이유를 보이고 첨부를 빼고 보낸다", async () => {
    const { fetch, container } = renderAlterPanel();
    await flush();
    fetch.on("POST", "/alter/attachment", () => jsonResponse({ message: "이 형식은 첨부할 수 없습니다." }, 400));
    fetch.on("POST", "/alter", () => sseResponse(sse("done", { message: "첨부 없이 답했습니다." })));
    await attachFile(container, new File(["x"], "표.pdf", { type: "application/pdf" }));
    expect(await screen.findByText(/이 형식은 첨부할 수 없습니다/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "표.pdf 제거" })).not.toBeInTheDocument();
    await sendMessage("그냥 알려 줘");
    await screen.findByText("첨부 없이 답했습니다.");
    expect(turnRequests(fetch)[0].body.context.attachments).toEqual([]);
  });
});

const formPage = (applyResult: { applied: number; skipped?: number; undo?: () => void }) => ({
  pageType: "formResponse",
  label: "출장 결재",
  getFormResponse: () => ({
    fields: [
      { fieldId: "title", label: "제목", type: "input" },
      { fieldId: "body", label: "기안문", type: "textarea" },
    ],
    responses: {},
  }),
  applyFormResponseDraft: jest.fn(() => applyResult),
});

const formDraftTurn = () =>
  sseResponse(
    sse("done", {
      message: "응답 초안을 만들었습니다.",
      skill: "form-response-draft",
      draft: { kind: "form-response", writeMode: "refine", byField: { title: "출장 결재", body: "12월 15일 교육청 출장" } },
    })
  );

describe("AlterPanel 응답 초안 반영(#868)", () => {
  test("양식에 넣기를 누르면 칸별 값이 화면에 들어가고 카드가 넣었다는 한 줄로 접힌다", async () => {
    const pageContext = formPage({ applied: 2 });
    const { fetch } = renderAlterPanel({ pageContext });
    await flush();
    fetch.on("POST", "/alter", () => formDraftTurn());
    await sendMessage("출장 결재 채워 줘");
    // 카드에는 쉬운 말 요약과 넣기 단추 하나, 나머지는 ⋯ 메뉴
    expect(await screen.findByText(/2칸 중 2칸 채움 · 아직 넣지 않음/)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "양식에 넣기" }));
    });
    expect(pageContext.applyFormResponseDraft).toHaveBeenCalledWith(
      expect.objectContaining({ byField: { title: "출장 결재", body: "12월 15일 교육청 출장" }, files: {} })
    );
    expect(await screen.findByText(/양식에 넣었어요 · 2칸 · 제출은 양식에서/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "양식에 넣기" })).not.toBeInTheDocument();
  });

  test("넣은 뒤 되돌리기를 누르면 넣기 전 값으로 돌리고 다시 넣을 수 있다", async () => {
    const undo = jest.fn();
    const pageContext = formPage({ applied: 2, undo });
    const { fetch } = renderAlterPanel({ pageContext });
    await flush();
    fetch.on("POST", "/alter", () => formDraftTurn());
    await sendMessage("출장 결재 채워 줘");
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "양식에 넣기" }));
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "되돌리기" }));
    });
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/양식에 넣었어요/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "양식에 넣기" })).toBeInTheDocument();
  });

  test("함께 올린 영수증 사진은 양식의 파일 칸에도 넣는다", async () => {
    const pageContext = {
      ...formPage({ applied: 3 }),
      getFormResponse: () => ({
        fields: [
          { fieldId: "title", label: "제목", type: "input" },
          { fieldId: "receipt", label: "영수증", type: "file" },
        ],
        responses: {},
      }),
    };
    const { fetch, container } = renderAlterPanel({ pageContext });
    await flush();
    fetch.on("POST", "/alter/attachment", () =>
      jsonResponse({ attachment: { kind: "image", name: "영수증.jpg", key: "img-key-1", mimeType: "image/jpeg" } })
    );
    fetch.on("POST", "/alter/attachment/form-file", ({ body }) =>
      jsonResponse({ key: "form-file-1", originalName: body.name })
    );
    fetch.on("POST", "/alter", () => formDraftTurn());
    const imageInput = container.querySelector('input[type="file"][accept^="image/"]') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(imageInput, { target: { files: [new File(["jpg"], "영수증.jpg", { type: "image/jpeg" })] } });
    });
    await screen.findByRole("button", { name: "영수증.jpg 제거" });
    await sendMessage("이 영수증으로 출장 결재 채워 줘");
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "양식에 넣기" }));
    });
    expect(await screen.findByText(/첨부 1개를 「영수증」 칸에 넣었습니다/)).toBeInTheDocument();
    expect(fetch.calls).toContainEqual(
      expect.objectContaining({
        method: "POST",
        path: "/alter/attachment/form-file",
        body: { season: "season-1", key: "img-key-1", name: "영수증.jpg" },
      })
    );
    expect(pageContext.applyFormResponseDraft).toHaveBeenCalledWith(
      expect.objectContaining({ files: { receipt: [expect.objectContaining({ key: "form-file-1" })] } })
    );
  });

  /** 파일 칸이 있는 응답 화면에 사진 한 장을 붙인 채로 연다. */
  const withPhoto = async () => {
    const pageContext = {
      ...formPage({ applied: 1 }),
      getFormResponse: () => ({ fields: [{ fieldId: "title", label: "제목", type: "input" }, { fieldId: "files", label: "첨부 파일", type: "file" }], responses: {} }),
    };
    const { fetch, container } = renderAlterPanel({ pageContext });
    await flush();
    fetch.on("POST", "/alter/attachment", () => jsonResponse({ attachment: { kind: "image", name: "사진.jpg", key: "img-1", mimeType: "image/jpeg" } }));
    fetch.on("POST", "/alter/attachment/form-file", ({ body }) => jsonResponse({ key: "copy-1", originalName: body.name }));
    const input = container.querySelector('input[type="file"][accept^="image/"]') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input, { target: { files: [new File(["jpg"], "사진.jpg", { type: "image/jpeg" })] } });
    });
    await screen.findByRole("button", { name: "사진.jpg 제거" });
    const turns = () => fetch.calls.filter((c) => c.method === "POST" && c.path === "/alter");
    return { pageContext, fetch, turns };
  };
  const files = { files: [expect.objectContaining({ key: "copy-1" })] };

  test("넣기만 해 달라는 사진은 초안 없이 바로 넣는다", async () => {
    const { pageContext, fetch, turns } = await withPhoto();
    fetch.on("POST", "/alter", () => sseResponse(sse("done", { message: "첨부한 파일을 양식의 파일 칸에 넣을게요.", conversationId: "c1" })));
    await sendMessage("첨부한 사진을 첨부 파일에 넣어주세요");
    expect(await screen.findByText("첨부 1개를 「첨부 파일」 칸에 넣었습니다.")).toBeInTheDocument();
    expect(screen.queryByText(/넣을게요/)).not.toBeInTheDocument();
    expect(turns()[0].body.context.filesOnly).toBe(true);
    expect(pageContext.applyFormResponseDraft).toHaveBeenCalledWith({ byField: {}, fillEmptyOnly: true, files });
  });

  test("글도 함께 부탁했는데 AI가 실패하면 사진은 넣고, 다시 시도는 사진을 함께 보낸다", async () => {
    const { pageContext, fetch, turns } = await withPhoto();
    fetch.on("POST", "/alter", () => sseResponse(sse("error", { code: "AI_REQUEST_REJECTED", message: "AI 모델이 이 요청을 받지 않았습니다.", conversationId: "c1" })));
    await sendMessage("사진 넣고 제목도 써 줘");
    expect(await screen.findByText("첨부 1개를 「첨부 파일」 칸에 넣었습니다.")).toBeInTheDocument();
    expect(turns()[0].body.context.filesOnly).toBeUndefined();
    expect(pageContext.applyFormResponseDraft).toHaveBeenCalledWith({ byField: {}, fillEmptyOnly: true, files });
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    });
    await flush();
    expect(turns()).toHaveLength(2);
    expect(turns()[1].body.context.attachments).toEqual([expect.objectContaining({ key: "img-1" })]);
  });

  test("바뀐 칸이 없으면 반영했다고 하지 않고 까닭을 보인다", async () => {
    const pageContext = formPage({ applied: 0, skipped: 2 });
    const { fetch } = renderAlterPanel({ pageContext });
    await flush();
    fetch.on("POST", "/alter", () => formDraftTurn());
    await sendMessage("출장 결재 채워 줘");
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "양식에 넣기" }));
    });
    expect(await screen.findByText(/변경된 내용이 없습니다/)).toBeInTheDocument();
    expect(screen.queryByText(/양식에 넣었어요/)).not.toBeInTheDocument();
  });
});
