import { TextDecoder, TextEncoder } from "util";
import { friendlyAlterError, readAlterSse, takeSseEvents } from "./sse";

if (typeof global.TextEncoder === "undefined") {
  (global as unknown as { TextEncoder: typeof TextEncoder }).TextEncoder = TextEncoder;
  (global as unknown as { TextDecoder: typeof TextDecoder }).TextDecoder = TextDecoder;
}

describe("alter sse parser", () => {
  test("maps stable codes and keeps a Korean message", () => {
    expect(friendlyAlterError({ code: "AI_NOT_ENABLED", message: "AI_NOT_ENABLED" })).toBe(
      "AI 기능이 활성화되지 않았습니다."
    );
    expect(friendlyAlterError({ code: "NOT_FOUND", message: "SEASON_NOT_FOUND" })).toBe(
      "학기를 찾을 수 없습니다."
    );
    expect(friendlyAlterError({ message: "이번 주 할 일이 없습니다." })).toBe(
      "이번 주 할 일이 없습니다."
    );
    expect(friendlyAlterError({ code: "PROVIDER_ERROR" })).toBe(
      "AI 생성에 실패했습니다. 잠시 후 다시 시도해 주세요."
    );
    expect(friendlyAlterError({ code: "TOOL_ERROR", message: "TOOL_ERROR" })).toBe(
      "작업을 하지 못했습니다."
    );
    expect(friendlyAlterError({ code: "LIMIT_REACHED" })).toBe("한도에 도달했습니다.");
    expect(friendlyAlterError({ code: "INVALID_INPUT" })).toBe("입력값을 확인해 주세요.");
    expect(friendlyAlterError({ code: "FORBIDDEN" })).toBe("권한이 없습니다.");
  });

  test("쓰는 중인 글(delta)은 빈칸과 줄바꿈까지 그대로 넘긴다", async () => {
    const chunks = ['event: delta\ndata: {"text":"첫째는"}\n\nevent: delta\nda', 'ta: {"text":"\\n\\n 둘째"}\n\nevent: delta\ndata: {"text":"","reset":true}\n\nevent: done\ndata: {"message":"끝"}\n\n'].map((one) => new TextEncoder().encode(one));
    const body = { getReader: () => ({ read: async () => (chunks.length ? { done: false, value: chunks.shift() } : { done: true }) }) } as unknown as ReadableStream<Uint8Array>;
    const said: string[] = [];
    const done = await readAlterSse({ ok: true, body }, { onStep: () => {}, onDelta: (text, reset) => said.push(reset ? "(거둠)" : text) });
    expect(said).toEqual(["첫째는", "\n\n 둘째", "(거둠)"]);
    expect(done.message).toBe("끝");
  });

  test("reads step, tool, done, and error events across chunks", async () => {
    const head = takeSseEvents(
      'event: step\ndata: {"message":"설정 확인 중..."}\n\nevent: tool\ndata: {"label":"할 일","status":"running"}\n\nevent: to'
    );
    expect(head.events.map((event) => event.step)).toEqual(["설정 확인 중...", "할 일 조회 중…"]);
    expect(head.rest).toBe("event: to");
    const tail = takeSseEvents(
      `${head.rest}ol\ndata: {"label":"할 일","status":"done","summary":"할 일 없음"}\n\n` +
        'event: done\ndata: {"message":"끝","skill":"agent"}\n\n'
    );
    expect(tail.events[0].step).toBe("할 일: 할 일 없음");
    // 서버가 정한 문구(text)가 있으면 그대로 쓴다. 저장되는 생각 과정과 같은 문구.
    const told = takeSseEvents('event: tool\ndata: {"label":"명단","status":"done","summary":"3명","text":"명단: 3명 확인"}\n\n');
    expect(told.events[0].step).toBe("명단: 3명 확인");
    expect(tail.events[1].done).toMatchObject({ message: "끝", skill: "agent" });

    const encoded = [
      new TextEncoder().encode(
        'event: error\ndata: {"code":"AI_NOT_ENABLED","message":"AI_NOT_ENABLED","conversationId":"c1"}\n\n'
      ),
    ];
    let index = 0;
    const body = {
      getReader: () => ({
        read: async () => {
          if (index >= encoded.length) return { done: true as const, value: undefined };
          const value = encoded[index];
          index += 1;
          return { done: false as const, value };
        },
      }),
    };
    await expect(
      readAlterSse({ ok: true, body: body as unknown as ReadableStream<Uint8Array> }, { onStep: () => {} })
    ).rejects.toThrow("AI 기능이 활성화되지 않았습니다.");
  });

  const readerFrom = (chunks: string[]) => {
    const encoded = chunks.map((chunk) => new TextEncoder().encode(chunk));
    let index = 0;
    return {
      ok: true,
      body: {
        getReader: () => ({
          read: async () => {
            if (index >= encoded.length) return { done: true as const, value: undefined };
            const value = encoded[index];
            index += 1;
            return { done: false as const, value };
          },
        }),
      } as unknown as ReadableStream<Uint8Array>,
    };
  };

  test("keeps a data line that is split across chunks", async () => {
    const payload = '{"message":"이번 주 할 일이 없습니다.","skill":"agent"}';
    const splitAt = payload.indexOf("할");
    const head = takeSseEvents(`event: done\ndata: ${payload.slice(0, splitAt)}`);
    expect(head.events).toEqual([]);
    const tail = takeSseEvents(`${head.rest}${payload.slice(splitAt)}\n\n`);
    expect(tail.events[0].done).toMatchObject({
      message: "이번 주 할 일이 없습니다.",
      skill: "agent",
    });

    const steps: string[] = [];
    const result = await readAlterSse(
      readerFrom([
        `event: step\ndata: {"message":"설정 확인 중..."}\n\nevent: done\ndata: ${payload.slice(0, splitAt)}`,
        `${payload.slice(splitAt)}\n\n`,
      ]),
      { onStep: (message) => steps.push(message) }
    );
    expect(steps).toEqual(["설정 확인 중..."]);
    expect(result.message).toBe("이번 주 할 일이 없습니다.");
  });

  test("keeps the event type when the chunk ends before data", async () => {
    const head = takeSseEvents("event: done\n");
    expect(head.events).toEqual([]);
    expect(head.rest).toBe("event: done\n");
    const tail = takeSseEvents(`${head.rest}data: {"message":"끝","skill":"agent"}\n\n`);
    expect(tail.events[0].done).toMatchObject({ message: "끝", skill: "agent" });

    const result = await readAlterSse(
      readerFrom(["event: done\n", 'data: {"message":"끝","skill":"agent"}\n\n']),
      { onStep: () => {} }
    );
    expect(result).toMatchObject({ message: "끝", skill: "agent" });
  });
});

describe("done 이벤트 필드 (2026-12-11 측정: 되묻기 카드가 화면에 안 보임)", () => {
  test("서버가 보낸 되묻기(ask)와 새 필드를 버리지 않는다", () => {
    const ask = { id: "a1", question: "누구에게 열까요?", options: [{ label: "교사" }, { label: "학생" }] };
    const { events } = takeSseEvents(
      `event: done\ndata: ${JSON.stringify({ message: "누구에게 열까요?", ask, futureField: 1 })}\n\n`
    );
    expect(events[0].done).toMatchObject({ message: "누구에게 열까요?", ask, futureField: 1 });
  });

  test("없는 필드는 기본값으로 채운다", () => {
    const { events } = takeSseEvents('event: done\ndata: {"text":"끝"}\n\n');
    expect(events[0].done).toMatchObject({ message: "끝", ask: null, links: [], draft: null });
  });
});

describe("끊긴 스트림(2026-12-11 5차 측정: 서버는 답을 저장했는데 화면은 network error)", () => {
  const encode = (text: string) => new TextEncoder().encode(text);
  const body = (chunks: string[], failAfter = false) => {
    let index = 0;
    return {
      ok: true,
      body: {
        getReader: () => ({
          read: async () => {
            if (index < chunks.length) return { done: false as const, value: encode(chunks[index++]) };
            if (failAfter) throw new TypeError("network error");
            return { done: true as const, value: undefined };
          },
        }),
      } as unknown as ReadableStream<Uint8Array>,
    };
  };

  test("읽다 끊기면 먼저 받은 대화 id를 오류에 담는다", async () => {
    await expect(
      readAlterSse(body(['event: conversation\ndata: {"conversationId":"c9"}\n\n', ": keep-alive\n\n"], true), {
        onStep: () => {},
      })
    ).rejects.toMatchObject({ name: "AlterStreamCut", conversationId: "c9" });
  });

  test("끝 표시 없이 닫혀도 끊긴 것으로 본다", async () => {
    await expect(
      readAlterSse(body(['event: conversation\ndata: {"conversationId":"c9"}\n\n']), { onStep: () => {} })
    ).rejects.toMatchObject({ name: "AlterStreamCut", conversationId: "c9" });
  });

  test("대화 id를 받으면 턴이 끝나기 전에 한 번 알린다", async () => {
    const seen: string[] = [];
    await expect(
      readAlterSse(
        body([
          'event: conversation\ndata: {"conversationId":"c9"}\n\n',
          'event: conversation\ndata: {"conversationId":"c9"}\n\n',
        ]),
        { onStep: () => {}, onConversation: (id) => seen.push(id) }
      )
    ).rejects.toMatchObject({ name: "AlterStreamCut" });
    expect(seen).toEqual(["c9"]);
  });
});
