import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import AiTaskCard from "./AiTaskCard";
import AiTaskChip, { AiTaskReviseButton, aiTaskItems } from "./AiTaskChip";
import { aiTaskMessageForAnswer, aiTaskOf, copyAiTask, modeSkill, planAiTaskMode, readCopiedImage, fullText, modeLabel, readCopiedAnswer, reviseFromDraft, reviseFromScreen, shareAiTask, TAiTask } from "./aiTask";
import { storedRowToMessage, withAiTaskAnswer } from "./chatMessage";

const task: TAiTask = {
  code: "AB2CD",
  kind: "document",
  title: "체험학습 안내문",
  text: "체험학습 안내문 초안을 부탁해요.",
  files: [
    { name: "작성 규칙.txt", text: "# 작성 규칙", role: "rules" },
    { name: "지금 문서.txt", text: "본문", role: "source" },
  ],
};

describe("AI 작업 요청 값", () => {
  it("저장된 aiTask만 읽고 모양이 틀리면 버린다", () => {
    expect(aiTaskOf(null)).toBeNull();
    expect(aiTaskOf({ code: "AB2CD" })).toBeNull();
    const read = aiTaskOf({ ...task, files: [...task.files, { name: 3 }], messageId: "m1", revise: "screen", extra: 1 });
    expect(read).toEqual({ ...task, messageId: "m1", revise: "screen" });
  });

  it("칩 이름은 고른 일을 붙인다", () => {
    expect(modeLabel(null)).toBe("AI 작업 요청");
    expect(modeLabel({ kind: "activity" })).toBe("AI 작업 요청 · 활동");
    expect(modeLabel({ revise: { from: "draft" } })).toBe("AI 작업 요청 · 고치기");
  });

  it("초안과 화면을 고칠 거리로 바꾼다", () => {
    expect(reviseFromDraft({ kind: "document", title: "가", content: "나" })).toEqual({ revise: { from: "draft", document: { title: "가", content: "나" } } });
    expect(reviseFromDraft({ kind: "activity", title: "퀴즈", fields: [] })?.revise?.activity).toMatchObject({ title: "퀴즈", fields: [] });
    expect(reviseFromDraft({ kind: "form" })).toBeNull();
    expect(reviseFromScreen({ getDocument: () => ({ title: "t", content: "  " }) })).toBeNull();
    expect(reviseFromScreen({ getDocument: () => ({ title: "t", content: "c" }) })).toEqual({ revise: { from: "screen", document: { title: "t", content: "c" } } });
    expect(reviseFromScreen({ getActivity: () => ({ title: "a", fields: [{}] }) })?.revise?.from).toBe("screen");
    expect(reviseFromScreen(null)).toBeNull();
  });

  it("복사하는 글에는 파일 내용이 붙는다", () => {
    const text = fullText(task);
    expect(text).toContain("----- 작성 규칙.txt -----\n# 작성 규칙");
    expect(text.startsWith(task.text)).toBe(true);
  });
});

describe("AI 작업 보내기", () => {
  it("파일을 받는 공유 창이면 글과 파일을 함께 보낸다", async () => {
    const share = jest.fn().mockResolvedValue(undefined);
    const out = await shareAiTask(task, task.files, [], { share, canShare: () => true, clipboard: {} as Clipboard } as any);
    expect(out).toBe("shared");
    expect(share.mock.calls[0][0].text).toBe(task.text);
    expect(share.mock.calls[0][0].files).toHaveLength(2);
  });

  it("파일을 못 받으면 글에 파일 내용을 붙이고, 공유 창이 없으면 복사한다", async () => {
    const share = jest.fn().mockResolvedValue(undefined);
    await shareAiTask(task, task.files, [], { share, canShare: () => false, clipboard: {} as Clipboard } as any);
    expect(share.mock.calls[0][0].files).toBeUndefined();
    expect(share.mock.calls[0][0].text).toContain("# 작성 규칙");
    const writeText = jest.fn().mockResolvedValue(undefined);
    expect(await shareAiTask(task, task.files, [], { clipboard: { writeText } } as any)).toBe("copied");
    expect(writeText).toHaveBeenCalledWith(fullText(task));
  });

  it("공유를 닫으면 취소, 오류면 실패", async () => {
    const abort = Object.assign(new Error("x"), { name: "AbortError" });
    expect(await shareAiTask(task, [], [], { share: jest.fn().mockRejectedValue(abort), clipboard: {} } as any)).toBe("cancelled");
    expect(await shareAiTask(task, [], [], { share: jest.fn().mockRejectedValue(new Error("x")), clipboard: {} } as any)).toBe("failed");
    expect(await copyAiTask(task, [], { clipboard: { writeText: jest.fn().mockRejectedValue(new Error("x")) } } as any)).toBe(false);
  });

  it("클립보드를 못 읽으면 빈 글", async () => {
    expect(await readCopiedAnswer({ clipboard: { readText: jest.fn().mockRejectedValue(new Error("x")) } } as any)).toBe("");
    expect(await readCopiedAnswer({ clipboard: { readText: jest.fn().mockResolvedValue("[Altsis #AB2CD]") } } as any)).toBe("[Altsis #AB2CD]");
  });
});

describe("AI 작업 요청 카드", () => {
  beforeEach(() => window.localStorage.clear());

  it("보내기 전에는 보내기 단추와 파일, 보낸 뒤에는 답변 가져오기", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText, readText: jest.fn().mockRejectedValue(new Error("no")) } });
    const onAnswer = jest.fn().mockResolvedValue(undefined);
    render(<AiTaskCard task={task} onAnswer={onAnswer} />);
    expect(screen.getByRole("button", { name: /AI 작업 보내기/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "지금 문서" }));
    expect(screen.getByRole("button", { name: "지금 문서" })).toHaveAttribute("aria-pressed", "false");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "복사" }));
    });
    expect(writeText.mock.calls[0][0]).not.toContain("----- 지금 문서.txt");
    expect(screen.getByText("AI에게 보냈어요")).toBeInTheDocument();
    // 클립보드를 못 읽으면 붙여 넣는 칸을 연다.
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /답변 가져오기/ }));
    });
    const box = screen.getByLabelText("AI 앱의 답변을 붙여 넣어 주세요");
    fireEvent.change(box, { target: { value: "[Altsis #AB2CD]\n# 제목\n본문" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "가져오기" }));
    });
    expect(onAnswer).toHaveBeenCalledWith("[Altsis #AB2CD]\n# 제목\n본문");
  });

  it("다시 열어도 보낸 요청이면 답변 가져오기가 먼저, 실패 문구는 카드에", async () => {
    window.localStorage.setItem("altsis.aiTask.sent.AB2CD", "1");
    Object.assign(navigator, { clipboard: { readText: jest.fn().mockResolvedValue("답") } });
    render(<AiTaskCard task={task} onAnswer={jest.fn().mockRejectedValue(new Error("답변 첫 줄의 번호를 찾지 못했어요."))} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /답변 가져오기/ }));
    });
    expect(screen.getByRole("status")).toHaveTextContent("번호를 찾지 못했어요");
  });
});

describe("칩과 고치기 단추", () => {
  it("칩은 고른 뒤 켜지고 누르면 꺼진다, 학생에게는 없다", () => {
    const onChange = jest.fn();
    const { rerender } = render(<AiTaskChip value={null} onChange={onChange} screenSource={() => null} />);
    fireEvent.click(screen.getByRole("button", { name: /AI 작업 요청/ }));
    expect(screen.queryByText("이 화면 고치기")).toBeNull();
    expect(screen.queryByText("새 출력 양식")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "새 활동" }));
    expect(onChange).toHaveBeenCalledWith({ kind: "activity" });
    rerender(<AiTaskChip value={{ kind: "activity" }} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /AI 작업 요청 · 활동/ }));
    expect(onChange).toHaveBeenLastCalledWith(null);
    rerender(<AiTaskChip value={null} onChange={onChange} student />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("문서·활동·응답 초안에만 「AI로 고치기」", () => {
    const onPick = jest.fn();
    const { rerender } = render(<AiTaskReviseButton draft={{ kind: "document", title: "가", content: "나" }} onPick={onPick} />);
    fireEvent.click(screen.getByRole("button", { name: "AI로 고치기" }));
    expect(onPick).toHaveBeenCalledWith({ revise: { from: "draft", document: { title: "가", content: "나" } } });
    rerender(<AiTaskReviseButton draft={{ kind: "form-response", byField: { f1: "병원비 지출" } }} onPick={onPick} />);
    fireEvent.click(screen.getByRole("button", { name: "AI로 고치기" }));
    expect(onPick).toHaveBeenLastCalledWith({ kind: "response", draftValues: { f1: "병원비 지출" } });
    rerender(<AiTaskReviseButton draft={{ kind: "form" }} onPick={onPick} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("저장된 말", () => {
  it("assistant 말의 aiTask만 읽는다", () => {
    const row = { _id: "m1", role: "assistant", content: "AI 작업 요청을 만들었어요.", aiTask: { ...task, messageId: "m1" } } as any;
    expect(storedRowToMessage(row).aiTask?.code).toBe("AB2CD");
    expect(storedRowToMessage({ ...row, role: "user" }).aiTask).toBeNull();
  });
});

describe("긴 답 받기(2026-12-19 웹 문서 잘림)", () => {
  const msgs = [{ id: "a-1", aiTask: { ...task, messageId: "m1" } }, { id: "u-2" }] as any[];

  it("채팅에 붙인 답은 표시로 그 요청을 찾아 받는 길로 보낸다", () => {
    expect(aiTaskMessageForAnswer(msgs, `[Altsis #ab2cd]\n${"<p>".repeat(5000)}`)).toBe("m1");
    expect(aiTaskMessageForAnswer(msgs, "[Altsis #ZZZZZ] 다른 요청")).toBeNull();
    expect(aiTaskMessageForAnswer(msgs, "그냥 질문")).toBeNull();
  });

  it("끝이 잘려 온 웹 문서면 요청 카드는 받기를 기다린다", () => {
    const rows = [{ _id: "r1", role: "assistant", content: "웹 문서 끝이 잘려 왔어요" }] as any[];
    const waiting = withAiTaskAnswer(msgs, "m1", { messages: rows, answered: false });
    expect(waiting[0].aiTask?.answeredAt).toBeUndefined();
    expect(waiting).toHaveLength(3);
    expect(withAiTaskAnswer(msgs, "m1", { messages: [], answered: true })[0].aiTask?.answeredAt).toBeTruthy();
  });
});

describe("넓힌 일(교사만, 2026-12-19)", () => {
  const labels = (args: Parameters<typeof aiTaskItems>[0]) => aiTaskItems(args).map((i) => i.label);

  it("화면에 맞는 일이 먼저, 관리자만 양식", () => {
    expect(labels({ pageType: "form-response" })).toEqual(["이 응답 쓰기", "새 문서", "새 활동", "그림", "웹 조사"]);
    expect(labels({ pageType: "syllabus-edit" })[0]).toBe("학습계획서 쓰기");
    expect(labels({ admin: true })).toEqual(["새 문서", "새 활동", "새 시간표 양식", "새 학습계획서 양식", "새 출력 양식", "그림", "웹 조사"]);
    const editor = aiTaskItems({ admin: true, pageType: "form-editor", formEditorType: "print" });
    expect(editor[0].label).toBe("이 양식 고치기");
    expect(editor[0].mode()).toEqual({ kind: "form", formType: "print" });
    expect(editor.map((i) => i.label)).not.toContain("새 출력 양식");
  });

  it("맡긴 일마다 보낼 초안 스킬과 칩 이름", () => {
    expect(modeSkill({ kind: "response" })).toBe("form-response-draft");
    expect(modeSkill({ kind: "syllabus" })).toBe("syllabus-draft");
    expect(modeSkill({ kind: "form", formType: "timetable" })).toBe("form-draft");
    expect(modeSkill({ kind: "image" })).toBeNull();
    expect(aiTaskOf({ ...task, kind: "form", formType: "print" })).toMatchObject({ kind: "form", formType: "print" });
    expect(aiTaskOf({ ...task, kind: "이상한 것" })?.kind).toBe("document");
  });

  it("그림 일: 복사한 그림을 보내고, 못 읽으면 그림 고르기를 연다", async () => {
    const png = new Blob(["png"], { type: "image/png" });
    expect(await readCopiedImage({ clipboard: { read: jest.fn().mockResolvedValue([{ types: ["text/plain", "image/png"], getType: async () => png }]) } } as any)).toBe(png);
    expect(await readCopiedImage({ clipboard: { read: jest.fn().mockRejectedValue(new Error("no")) } } as any)).toBeNull();
    const gif = new Blob(["g"], { type: "image/gif" });
    expect(await readCopiedImage({ clipboard: { read: jest.fn().mockResolvedValue([{ types: ["image/gif"], getType: async () => gif }]) } } as any)).toBe(gif);
    const html = new Blob(['<img src="data:image/png;base64,iVBORw0KGgo=">'], { type: "text/html" });
    const fromHtml = await readCopiedImage({ clipboard: { read: jest.fn().mockResolvedValue([{ types: ["text/html"], getType: async () => html }]) } } as any);
    expect(fromHtml?.type).toBe("image/png");
    expect(fromHtml?.size).toBe(8);
    window.localStorage.setItem("altsis.aiTask.sent.IMG01", "1");
    Object.assign(navigator, { clipboard: { read: jest.fn().mockResolvedValue([]) } });
    const onAnswer = jest.fn().mockResolvedValue(undefined);
    render(<AiTaskCard task={{ ...task, code: "IMG01", kind: "image", files: [] }} onAnswer={onAnswer} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /답변 가져오기/ }));
    });
    expect(screen.getByRole("button", { name: "그림 고르기" })).toBeInTheDocument();
    const file = new File(["png"], "a.png", { type: "image/png" });
    await act(async () => {
      fireEvent.change(screen.getByLabelText("받은 그림"), { target: { files: [file] } });
    });
    await waitFor(() => expect(onAnswer).toHaveBeenCalled());
    expect(onAnswer.mock.calls[0][0].image).toMatch(/^data:image\/png;base64,/);
  });
});

describe("planAiTaskMode", () => {
  it("계획 카드에서 맡길 일: 바깥 AI가 받을 수 있는 스킬만", () => {
    const screen = { revise: { from: "screen" as const, document: { title: "안내", content: "본문" } } };
    expect(planAiTaskMode("form-response", {})).toEqual({ kind: "response" });
    expect(planAiTaskMode("syllabus", {})).toEqual({ kind: "syllabus" });
    expect(planAiTaskMode("form", { formType: "print" })).toEqual({ kind: "form", formType: "print" });
    expect(planAiTaskMode("form", { formType: "general" })).toBeNull();
    expect(planAiTaskMode("document", { refine: true, screen })).toBe(screen);
    expect(planAiTaskMode("document", { refine: false, screen })).toEqual({ kind: "document" });
    expect(planAiTaskMode("activity", { refine: true, screen: null })).toEqual({ kind: "activity" });
    expect(planAiTaskMode("evaluation", {})).toBeNull();
    expect(planAiTaskMode(null, {})).toBeNull();
  });
});
