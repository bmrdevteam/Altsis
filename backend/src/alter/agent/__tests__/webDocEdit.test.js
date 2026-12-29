import { WEB_DOC_TYPE, outsideFiles } from "../../core/webPage.js";
import { cutOffCall, unbackedCard } from "../../core/unbackedLookup.js";
import { createFinalChecks } from "../finalChecks.js";
import { hasDocMark, hasWebDocMark, isDocEdit, priorDocFromHistory, unmarkDoc } from "../../core/draftEdit.js";
import { POST_STEPS } from "../postProcess/steps.js";
import writeDocument from "../../tools/defs/writeDocument.tool.js";
import { editNote } from "../turnNotes/local.js";
import { turnDataFor } from "../turnData.js";

// 2026-12-18 시험 서버: "성경읽기 앱 만들어줘" 뒤 "성경읽기 체크표가 있어야지"에 웹 문서를 고치지 않고
// 일반 문서 「매일 성경」을 새로 만들었다. 고친 웹 문서도 이름이 바뀌어 다른 문서처럼 보였다.
const APP = `<!doctype html>
<html><head><title>매일 성경</title></head>
<body><h1>매일 성경</h1><nav><button>홈</button><button>성경</button></nav>
<script>const store = localStorage.getItem("bible");</script>
</body></html>`;
const APP2 = APP.replace("</nav>", "<button>체크표</button></nav>");

const webRow = (title, version = 1) => ({
  role: "assistant",
  content: `앱을 만들었어요.\n\n[작성한 웹 문서「${title}」${version > 1 ? ` ${version}판` : ""}. 실행하는 HTML 앱. 사용자 화면의 카드에 있는 버튼: 실행하기]\n${APP}`,
});

// 앱은 웹 앱 도구가 만든다(core/webApp.js). 기록 줄은 머리만 남고, 가장 최근이 웹 앱이면 글 문서 고치기로 보지 않는다.
describe("기록 줄의 웹 앱은 글 문서 고치기로 보지 않는다", () => {
  test("가장 최근 초안이 웹 앱이면 앞 글 문서가 없다", () => {
    const doc = { role: "assistant", content: "안내문을 썼어요.\n\n[작성한 문서「가정통신문」. 사용자 화면의 카드에 있는 버튼: PDF로 받기]\n# 안내" };
    expect(priorDocFromHistory([doc])).toEqual({ title: "가정통신문", content: "# 안내" });
    expect(priorDocFromHistory([doc, webRow("성경 읽기 앱")])).toBeNull();
    expect(hasDocMark(webRow("성경 읽기 앱").content)).toBe(true);
    expect(hasWebDocMark(webRow("성경 읽기 앱", 2).content)).toBe(true);
    expect(isDocEdit("체크표가 있어야지", null)).toBe(false);
  });

  test("write_document에 HTML 페이지가 오면 한 번 웹 앱 도구로 돌려보내고, 다시 오면 글 문서로 받는다", async () => {
    const ctx = { turnFacts: {}, userMessage: "성경읽기앱 만들어줘" };
    const first = await writeDocument.handler(ctx, { title: "성경 읽기 앱", content: APP });
    expect(first.redo).toBe(true);
    expect(first.summary).toContain("make_web_app");
    const again = await writeDocument.handler(ctx, { title: "성경 읽기 앱", content: APP });
    expect(again.draft).toMatchObject({ docType: "general", title: "성경 읽기 앱" });
  });

  test("서버가 대화에서 읽은 웹 앱은 턴 자료(남이 쓴 글 칸)로 싣는다", () => {
    const facts = {};
    const ctx = { pageContext: { priorWebApp: { title: "성경 읽기 앱", html: APP, version: 2 } } };
    const data = turnDataFor({ input: {}, notes: {}, turnFacts: facts, ctx });
    expect(data).toContain("[이 대화의 웹 앱] 「성경 읽기 앱」 2판");
    expect(data).toContain("edit_web_app");
    expect(facts.untrustedRead).toBe(true);
    expect(turnDataFor({ input: {}, notes: {}, turnFacts: {}, ctx: {} })).toBe("");
  });

  test("글 문서 고치기 안내에는 웹 앱 분기가 없다", () => {
    const prior = { title: "가정통신문", content: "# 안내\n준비물: 물" };
    expect(editNote("안내문 내용에서 준비물을 고쳐 줘", prior)).toContain("write_document");
    expect(editNote("준비물을 고쳐 줘", null)).toBe("");
  });
});

describe("기록 머리 줄을 흉내 낸 제목·본문", () => {
  const head = "[작성한 웹 문서「성경 읽기 앱」. 실행하는 HTML 앱. 사용자 화면의 카드에 있는 버튼: 실행하기]";

  test("머리 줄을 떼고 이름·본문만 남긴다", () => {
    expect(unmarkDoc({ title: head, content: `${head}\n${APP2}` })).toEqual({ title: "성경 읽기 앱", content: APP2 });
    expect(unmarkDoc({ title: "가정통신문", content: "# 안내" })).toEqual({ title: "가정통신문", content: "# 안내" });
  });

  test("도구 없이 답에 머리 줄과 HTML을 써도 후처리가 앱 카드로 옮기지 않는다(앱은 도구가 만든다)", async () => {
    const step = POST_STEPS.find((one) => one.name === "inline-draft");
    const state = { result: { text: `${head}\n${APP2}`, draft: null, ask: null, confirmation: null } };
    await step.run(state, { input: { message: "체크표", history: [webRow("성경 읽기 앱")] }, mode: "chat", schoolName: "" });
    expect(state.result.draft?.docType === WEB_DOC_TYPE).toBe(false);
  });
});

// 2026-12-19 시험 서버: 후속 요청 다섯 번에 "미리보기 카드로 만들어 드렸습니다"라고 했지만 카드가 없었다(도구 호출 없음).
describe("카드가 없는데 카드가 있다고 한 답", () => {
  const byName = new Map([["write_document", { readOnly: true, makes: "문서·웹 페이지" }]]);

  test("이번 턴 카드가 없으면 카드를 말한 문장을 되돌리고, 앞 턴·부정 문장은 넘긴다", () => {
    const said = "성경 66권 목록을 반영해 미리보기 카드로 만들어 드렸습니다. 카드에서 확인해 보세요.";
    expect(unbackedCard({ text: said, byName })[0].tool).toContain("write_document");
    expect(unbackedCard({ text: "앞서 만든 카드에서 실행해 보세요.", byName })).toEqual([]);
    // 첫 말이면 앞서 만든 카드가 있을 수 없다
    expect(unbackedCard({ text: "앞서 만든 기안 카드에서 내려받을 수 있습니다.", byName, firstTurn: true })[0].why).toContain("앞서 만든 카드가 없으니");
    expect(unbackedCard({ text: "운영 요령을 카드로 만들었습니다.", byName, asksNew: true })[0].why).toContain("앞 턴 카드로 답을 대신하지 마세요");
    expect(unbackedCard({ text: "카드를 만들지 못했습니다.", byName })).toEqual([]);
    // 할 수 있다는 말은 카드가 있다는 말이 아니다
    expect(unbackedCard({ text: "모델을 알려 주시면 변경 카드를 만들어 드릴 수 있습니다.", byName })).toEqual([]);
    // 앞 문서가 있으면 그 카드의 버튼 안내는 넘기고, 이번에 했다는 말은 그대로 되돌린다
    const prior = { title: "공개수업 안내", content: "본문" };
    expect(unbackedCard({ text: "네, 문서 카드의 메뉴에서 「PDF로 받기」를 누르면 됩니다.", byName, prior })).toEqual([]);
    expect(unbackedCard({ text: "네, 문서 카드의 메뉴에서 「PDF로 받기」를 누르면 됩니다.", byName })).toHaveLength(1);
    expect(unbackedCard({ text: said, byName, prior })).toHaveLength(1);
    expect(unbackedCard({ text: "글자를 크게 바꿨어요. 카드에서 확인해 보세요.", byName, prior })).toHaveLength(1);
    expect(unbackedCard({ text: "체크표를 넣었어요.", byName })).toEqual([]);
  });

  test("되돌림 목록이 카드 없는 답과 출력 한도에서 끊긴 응답을 한 번 되돌린다", () => {
    const turn = { draft: null, confirmation: null, unread: () => [], byName, called: new Set(), read: new Set(), userMessage: "아니라고", finish: "" };
    const checks = createFinalChecks();
    const hit = checks.next("수정해 미리보기 카드로 만들어 드렸습니다.", turn);
    expect(hit.id).toBe("read");
    expect(hit.payload.note).toContain("카드를 하나도 만들지 않았는데");
    expect(createFinalChecks().next("다 만들었어요.", { ...turn, finish: "length" }).payload.note).toContain("출력 길이 한도");
    expect(createFinalChecks().next("수정해 미리보기 카드로 만들어 드렸습니다.", { ...turn, draft: { kind: "document" } })).toBeNull();
    expect(cutOffCall({ finish: "stop" })).toEqual([]);
  });

  test("막힌 창에서 실패하는 바깥 통신(fetch)도 한 번 돌려보낸다", () => {
    expect(outsideFiles("<script>fetch('https://bible.example/api')</script>")).toHaveLength(1);
    expect(outsideFiles(APP2)).toHaveLength(0);
  });
});

