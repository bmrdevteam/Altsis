/**
 * AlterPanel 컴포넌트 시험 도우미(#876). 시험 파일에서만 불러 쓴다.
 * 로그인·Alter 문맥·API 훅·fetch(SSE 포함)를 대역으로 바꾸고 패널을 그린다.
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

/** 시험이 바꾸는 상태. jest.mock 공장 함수는 mock으로 시작하는 이름만 볼 수 있다. */
export const mockPanelEnv: {
  auth: Record<string, any>;
  alter: Record<string, any>;
  api: Record<string, Record<string, jest.Mock>>;
  navigate: jest.Mock;
} = {
  auth: {},
  alter: {},
  api: {},
  navigate: jest.fn(),
};

jest.mock("contexts/authContext", () => ({
  useAuth: () => mockPanelEnv.auth,
  useAuthMaybe: () => mockPanelEnv.auth,
}));
jest.mock("contexts/alterContext", () => {
  const actual = jest.requireActual("contexts/alterContext");
  return { ...actual, useAlter: () => mockPanelEnv.alter };
});
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => mockPanelEnv.api,
}));
// 마크다운 보기·편집기는 ESM 묶음(react-markdown, tiptap)을 쓴다. 패널 흐름은 글이 보이는지만 보므로 글 그대로 그린다.
jest.mock("components/markdown", () => ({
  MarkdownViewer: ({ content }: { content: string }) => <div data-testid="markdown">{content}</div>,
  MarkdownWysiwygView: ({ content, value }: { content?: string; value?: string }) => (
    <div data-testid="markdown-wysiwyg">{content ?? value ?? ""}</div>
  ),
  MarkdownEditor: () => null,
  useEditorDraft: () => ({}),
}));
// 코드 편집기(CodeMirror)는 ESM 묶음이라 jest가 읽지 못한다. 패널 흐름과 상관없으므로 빈 상자로 둔다.
jest.mock("components/markdown/canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("hooks/useAppNavigate", () => ({
  useAppNavigate: () => mockPanelEnv.navigate,
}));

// eslint-disable-next-line import/first
import AlterPanel from "../../AlterPanel";

export const SCHOOL_ID = "school-1";
export const USER_ID = "user-1";
export const SEASON_ID = "season-1";

/** 서버가 보내는 SSE 한 덩어리 */
export const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

/**
 * 손으로 흘려 보내는 SSE 응답. push로 이벤트를 보내고 end로 닫거나 cut으로 끊는다.
 * 시험은 응답이 반쯤 온 상태(작업 중)를 볼 수 있다.
 */
export const sseStream = () => {
  const encoder = new TextEncoder();
  const queue: Uint8Array[] = [];
  let closed = false;
  let failure: unknown = null;
  let wake: (() => void) | null = null;
  const poke = () => {
    const fn = wake;
    wake = null;
    fn?.();
  };
  const reader = {
    read: async (): Promise<{ done: boolean; value?: Uint8Array }> => {
      while (!queue.length && !closed && !failure) {
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
      }
      if (queue.length) return { done: false, value: queue.shift() };
      if (failure) throw failure;
      return { done: true };
    },
    cancel: async () => {
      closed = true;
      poke();
    },
    releaseLock: () => {},
  };
  const abortError = () => {
    const err = new Error("The operation was aborted.");
    err.name = "AbortError";
    return err;
  };
  return {
    response: {
      ok: true,
      status: 200,
      headers: new Map([["content-type", "text/event-stream; charset=utf-8"]]),
      body: { getReader: () => reader },
      /** fakeFetch가 요청의 중단 신호를 잇는다. 중단하면 읽기가 AbortError로 끝난다. */
      bindSignal: (signal?: AbortSignal | null) => {
        signal?.addEventListener("abort", () => {
          failure = abortError();
          poke();
        });
      },
    },
    push: (chunk: string) => {
      queue.push(encoder.encode(chunk));
      poke();
    },
    end: () => {
      closed = true;
      poke();
    },
    cut: (err: unknown = new TypeError("network error")) => {
      failure = err;
      poke();
    },
  };
};

/** 다 받은 SSE 응답 */
export const sseResponse = (...chunks: string[]) => {
  const stream = sseStream();
  for (const chunk of chunks) stream.push(chunk);
  stream.end();
  return stream.response;
};

/** 앞단(프록시)이 본문 없이 주는 502·503·504 */
export const gatewayResponse = (status = 503) => ({
  ok: false,
  status,
  headers: new Map([["content-type", "text/html"]]),
  json: async () => {
    throw new SyntaxError("not json");
  },
  text: async () => "<html>Service Unavailable</html>",
});

export const jsonResponse = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: new Map([["content-type", "application/json"]]),
  json: async () => body,
  text: async () => JSON.stringify(body),
});

type Route = {
  method: string;
  match: (path: string) => boolean;
  reply: (init: { path: string; body: any; url: string }) => any;
};

/**
 * fetch 대역. 경로(/api/ai 뒤)와 방법으로 답을 고른다. 고르지 못한 요청은 빈 JSON을 돌려준다.
 * calls에는 [방법, 경로, 본문]이 쌓인다.
 */
export const fakeFetch = () => {
  const routes: Route[] = [];
  const calls: { method: string; path: string; body: any }[] = [];
  const fn = jest.fn(async (input: any, init: any = {}) => {
    const url = String(input);
    const path = url.replace(/^.*\/api\/ai/, "");
    const method = String(init.method || "GET").toUpperCase();
    let body: any = init.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        /* 문자열 그대로 둔다 */
      }
    }
    calls.push({ method, path, body });
    const signal: AbortSignal | undefined = init.signal;
    if (signal?.aborted) {
      const err = new Error("The operation was aborted.");
      err.name = "AbortError";
      throw err;
    }
    for (let i = routes.length - 1; i >= 0; i -= 1) {
      const route = routes[i];
      if (route.method === method && route.match(path)) {
        const res = await route.reply({ path, body, url });
        res?.bindSignal?.(signal);
        return res;
      }
    }
    return jsonResponse({});
  });
  const on = (method: string, pathOrTest: string | RegExp, reply: Route["reply"]) => {
    const match =
      typeof pathOrTest === "string"
        ? (path: string) => path.split("?")[0] === pathOrTest
        : (path: string) => pathOrTest.test(path);
    routes.push({ method: method.toUpperCase(), match, reply });
  };
  /** 한 번만 쓰는 답들을 차례로 */
  const queue = (method: string, pathOrTest: string | RegExp, replies: Route["reply"][]) => {
    let i = 0;
    on(method, pathOrTest, (init) => replies[Math.min(i++, replies.length - 1)](init));
  };
  return { fn, calls, on, queue };
};

export type FakeFetch = ReturnType<typeof fakeFetch>;

export const teacher = () => ({
  _id: USER_ID,
  userName: "김교사",
  auth: "member",
  schools: [{ school: SCHOOL_ID }],
});

/** 패널을 그린다. role이 student면 학생 모드다. */
export const renderAlterPanel = ({
  role = "teacher",
  pageContext = null,
  path = "/",
  user,
  mySkills = [],
}: {
  role?: string;
  pageContext?: any;
  path?: string;
  user?: Record<string, any>;
  mySkills?: { _id: string; name: string }[];
} = {}) => {
  const fetch = fakeFetch();
  (global as any).fetch = fetch.fn;
  const currentUser = user || (role === "student" ? { ...teacher(), auth: "student", userName: "이학생" } : teacher());
  mockPanelEnv.auth = {
    currentUser,
    currentSchool: { _id: SCHOOL_ID, schoolName: "햇살중학교", aiEnabled: true },
    currentRegistration: { _id: "reg-1", role, season: SEASON_ID },
    currentSeason: { _id: SEASON_ID, period: { start: "2026-03-01", end: "2027-02-28" } },
  };
  mockPanelEnv.alter = {
    pageContext,
    isFullscreen: false,
    isOpen: true,
    toggleFullscreen: jest.fn(),
    setIsWorking: jest.fn(),
    setHasBackgroundResult: jest.fn(),
    pendingConversationId: null,
    clearPendingConversation: jest.fn(),
  };
  mockPanelEnv.api = {
    AIAPI: { RMyAiUsage: jest.fn(async () => null) },
    AlterSkillAPI: { RAlterSkills: jest.fn(async () => ({ skills: mySkills })) },
    BoardAPI: { RBoards: jest.fn(async () => ({ boards: [] })) },
    FormAPI: { CForm: jest.fn(async () => ({})) },
  };
  mockPanelEnv.navigate = jest.fn();
  const onClose = jest.fn();
  const view = () => (
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AlterPanel onClose={onClose} />
    </MemoryRouter>
  );
  const utils = render(view());
  /** 패널을 연 채로 다른 화면으로 옮긴다. */
  const changePage = (next: any) => {
    mockPanelEnv.alter = { ...mockPanelEnv.alter, pageContext: next };
    utils.rerender(view());
  };
  return { ...utils, fetch, onClose, changePage };
};

/** 기다리는 약속과 타이머를 한 번 흘려 보낸다. */
export const flush = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

// 입력 칸은 안내 글 없이 칸 이름(aria-label)으로 찾는다(2026-12-19 안내 글을 뺌).
export const composer = () => screen.getByRole("textbox", { name: "Alter에게 보낼 말" });

/** 입력란에 쓰고 보내기를 누른다. */
export const sendMessage = async (text: string) => {
  fireEvent.change(composer(), { target: { value: text } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "보내기" }));
  });
};

/** 보낸 턴 요청들(POST /alter) */
export const turnRequests = (fetch: FakeFetch) => fetch.calls.filter((call) => call.method === "POST" && call.path === "/alter");
