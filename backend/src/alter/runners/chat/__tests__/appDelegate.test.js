import { appFaults, findApp, readApp, writeApp } from "../appDelegate.js";

const page = (code, body = '<button type="button" id="go">시작</button>') => `<!DOCTYPE html><html><body>${body}<script>${code}</script></body></html>`;
const GOOD = page('document.getElementById("go").addEventListener("click", () => {});');
const made = (html, title = "분수 퀴즈") => `<<<MAKE>>>\n<<<TITLE>>>\n${title}\n<<<HTML>>>\n${html}\n<<<ANSWER>>>\n10문제를 푸는 앱입니다.\n<<<END>>>`;
const turn = (message, { html, ...input } = {}) => ({
  ctx: { now: "2026-12-30T01:00:00Z", pageContext: html ? { priorWebApp: { title: "분수 퀴즈", html, version: 1 } } : {} },
  input: { message, history: [], ...input },
});
const says = (...texts) => {
  const seen = [];
  return { seen, complete: async (call) => (seen.push(call), { text: texts.shift(), usage: { inputTokens: 1, outputTokens: 1 } }) };
};

test("새 앱은 판단하는 호출이 앱이라고 했을 때만, 앱이 있는 대화는 늘 앱 스킬이 먼저 본다", () => {
  expect(findApp({ prepared: turn("구구단 게임 만들어 줘") })).toBeNull();
  expect(findApp({ prepared: turn("구구단 게임 만들어 줘"), made: true })).toEqual({ prior: null });
  expect(findApp({ prepared: turn("간단한 스네이크 게임을 HTML 페이지로 만들어 줘") })).toEqual({ prior: null });
  expect(findApp({ prepared: turn("글씨를 키워 줘", { html: GOOD }) }).prior.version).toBe(1);
  expect(findApp({ prepared: turn("학교 홈페이지 만들어 줘"), made: true })).toBeNull();
  expect(findApp({ prepared: turn("Make a quiz app"), made: true })).toBeNull();
  expect(findApp({ prepared: turn("이걸로 앱 만들어 줘", { attachments: [{}] }), made: true })).toBeNull();
});

test("돌리지 않고 알 수 있는 고장을 찾는다", () => {
  expect(appFaults(GOOD)).toEqual([]);
  expect(appFaults(page("const a = ;"))[0]).toContain("스크립트를 읽을 수 없습니다");
  expect(appFaults(page('alert("맞았어요")'))[0]).toContain("alert()");
  expect(appFaults(page("openConfirm(); ui.confirm();"))).toEqual([]);
  expect(appFaults(page("", "<form><input></form>"))[0]).toContain("form 제출");
  expect(appFaults(page('document.getElementById("score").textContent = 1;'))[0]).toContain("score");
  expect(appFaults(page('const el = document.createElement("p"); el.id = "score"; document.getElementById("score");'))).toEqual([]);
  expect(appFaults('<!DOCTYPE html><script type="application/json">{"a":1}</script>')).toEqual([]);
});

test("끝까지 오지 않은 HTML은 비어 있다", () => {
  expect(readApp(made(GOOD))).toMatchObject({ act: "make", title: "분수 퀴즈", html: GOOD });
  expect(readApp(`<<<MAKE>>>\n<<<TITLE>>>\n퀴즈\n<<<HTML>>>\n${GOOD}`).html).toBe("");
  expect(readApp("<<<PASS>>>").act).toBe("pass");
  expect(readApp("글").act).toBe("unread");
});

test("새 앱을 쓰고, 고장이 있으면 까닭을 주고 다시 받는다", async () => {
  const { seen, complete } = says(made(page('alert("끝")')), made(GOOD));
  const out = await writeApp({ prepared: turn("분수 웹 퀴즈 만들어 줘"), app: { prior: null }, complete });
  expect(out).toMatchObject({ text: "10문제를 푸는 앱입니다.", toolNames: ["make_web_app"], draft: { docType: "web", title: "분수 퀴즈", content: GOOD } });
  expect(seen[1].messages[2].content).toContain("alert()");
  expect((await writeApp({ prepared: turn("분수가 뭐야"), app: { prior: null }, ...says("<<<PASS>>>") })).why).toBe("pass");
});

test("열어 보다 멈추는 앱은 오류가 난 줄을 주고 다시 받는다", async () => {
  const { seen, complete } = says(made(page("let board;\nfunction draw() {\n  return board[0][0];\n}\ndraw();")), made(GOOD));
  expect((await writeApp({ prepared: turn("테트리스 만들어 줘"), app: { prior: null }, complete })).draft.content).toBe(GOOD);
  expect(seen[1].messages[2].content).toContain("오류가 난 줄: return board[0][0];");
});

test("앱의 설명서는 앱의 HTML을 바탕으로 문서 스킬이 쓴다", async () => {
  const app = { prior: { title: "분수 퀴즈", html: GOOD, version: 1 } };
  const write = jest.fn(async () => ({ text: "설명서입니다.", draft: { kind: "document", title: "사용 설명서" }, usage: null }));
  const out = await writeApp({ prepared: turn("사용 설명서를 문서로 써 줘", { html: GOOD }), app, write, ...says("<<<NEW>>>\n사용 설명서") });
  expect(out.draft.title).toBe("사용 설명서");
  expect(write.mock.calls[0][0].part.note).toContain(GOOD);
});

test("이 대화의 앱은 바꿀 곳만 받아 다음 판으로 낸다", async () => {
  const app = { prior: { title: "분수 퀴즈", html: GOOD, version: 1 } };
  const edit = (find, to) => `<<<EDIT>>>\n<<<FIND>>>\n${find}\n<<<TO>>>\n${to}\n<<<ANSWER>>>\n단추 글을 바꿨습니다.\n<<<END>>>`;
  const { seen, complete } = says(edit("없는 글", "x"), edit(">시작<", ">출발<"));
  const out = await writeApp({ prepared: turn("단추를 출발로 바꿔 줘", { html: GOOD }), app, complete });
  expect(out.draft).toMatchObject({ version: 2, title: "분수 퀴즈", content: GOOD.replace("시작", "출발") });
  expect(seen).toHaveLength(2);
  const old = page('alert("끝")');
  const kept = await writeApp({ prepared: turn("단추를 출발로 바꿔 줘", { html: old }), app: { prior: { ...app.prior, html: old } }, ...says(edit(">시작<", ">출발<")) });
  expect(kept.draft.version).toBe(2); // 앞 앱에 있던 고장은 막지 않는다
});
