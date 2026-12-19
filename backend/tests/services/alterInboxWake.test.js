/**
 * 요청함 깨우기: 웹훅 본문에는 요청 id와 종류만, 키는 Bearer로. 실패하면 정해진 만큼 다시 보내고 410이면 멈춘다.
 * 돌아온 결과는 요청이 정한 저장 위치·고정 입력으로 덮어써 도구에 넘긴다.
 */
import { postWake, publicInboxSetting, wakeAgent } from "../../src/services/alterInboxWake.js";
import { inboxToolArgs, returnedMessage } from "../../src/services/alterInboxResults.js";

describe("inbox wake", () => {
  test("posts only the request id and kind with the bearer key", async () => {
    const sent = [];
    const status = await postWake({ url: "https://hooks.example/run", key: "k1" }, { requestId: "req_1", kind: "document" }, async (url, opts) => {
      sent.push([url, opts]);
      return { status: 200 };
    });
    expect(status).toBe(200);
    expect(sent[0][1].headers.Authorization).toBe("Bearer k1");
    expect(JSON.parse(sent[0][1].body)).toEqual({ source: "altsis", event: "inbox.request.created", requestId: "req_1", kind: "document" });
  });

  test("retries failures, stops on 410 and records the outcome", async () => {
    const notes = [];
    const codes = [500, 502, 200];
    const out = await wakeAgent("eval", "u1", { requestId: "req_1", kind: "document" }, {
      setting: { webhookUrl: "https://hooks.example/run", webhookKey: "" },
      post: async () => ({ status: codes.shift() }),
      sleep: async () => {},
      noteWake: async (...args) => notes.push(args),
    });
    expect(out).toBe("sent");
    expect(notes[0][3]).toBe("sent");
    let tries = 0;
    const gone = await wakeAgent("eval", "u1", { requestId: "req_2", kind: "document" }, {
      setting: { webhookUrl: "https://hooks.example/run" },
      post: async () => {
        tries += 1;
        return { status: 410 };
      },
      sleep: async () => {},
      noteWake: async () => {},
    });
    expect(gone).toBe("gone");
    expect(tries).toBe(1);
    const none = await wakeAgent("eval", "u1", { requestId: "req_3" }, { setting: null });
    expect(none).toBe("none");
  });

  test("the public setting never shows the key", () => {
    const row = publicInboxSetting({ enabled: true, webhookUrl: "https://x", webhookKey: "enc:v1:abc", version: 3 });
    expect(row).toEqual({ enabled: true, emailNotify: false, webhookUrl: "https://x", hasWebhookKey: true, version: 3, lastWake: null });
  });
});

describe("inbox results", () => {
  test("the request target and fixed inputs win over the agent's", () => {
    const args = inboxToolArgs(
      { kind: "activity", target: { board: "과학" } },
      { title: "퀴즈", board: "다른 보드", publish: true, next_steps: ["x"], questions: [] }
    );
    expect(args).toEqual({ title: "퀴즈", questions: [], board: "과학", publish: false });
  });

  test("the returned message names the app and says nothing is saved yet", () => {
    expect(returnedMessage({ title: "안내" }, "피클", true)).toContain("아직 저장하지 않았어요");
    expect(returnedMessage({ title: "" }, "", false)).toContain("내 AI가");
  });
});
