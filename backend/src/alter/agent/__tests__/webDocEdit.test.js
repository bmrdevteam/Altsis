import { WEB_DOC_TYPE, webPageIn } from "../../core/webPage.js";
import { hasDocMark, hasWebDocMark, isDocEdit, priorDocFromHistory, unmarkDoc } from "../../core/draftEdit.js";
import { POST_STEPS } from "../postProcess/steps.js";
import writeDocument from "../../tools/defs/writeDocument.tool.js";
import { editNote } from "../turnNotes/local.js";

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

describe("기록 줄의 웹 문서", () => {
  test("웹 문서 머리 줄에서 제목·판·웹 문서임을 읽는다", () => {
    expect(priorDocFromHistory([webRow("성경 읽기 앱", 2)])).toEqual({ title: "성경 읽기 앱", content: APP, web: true, version: 2 });
    const plain = priorDocFromHistory([{ role: "assistant", content: "[작성한 문서「안내문」. 버튼: PDF]\n# 안내" }]);
    expect(plain).toMatchObject({ title: "안내문", web: false, version: 1 });
    expect(hasDocMark(webRow("앱").content)).toBe(true);
    expect(hasWebDocMark(webRow("앱").content)).toBe(true);
    expect(hasWebDocMark("[작성한 문서「안내문」. 버튼]\n# 안내")).toBe(false);
  });

  test("웹 문서 뒤의 말은 새로 만들라는 말이 아니면 고치기 후보다(낱말로 가르지 않는다)", () => {
    const prior = priorDocFromHistory([webRow("성경 읽기 앱")]);
    expect(isDocEdit("성경읽기 체크표가 있어야지", prior)).toBe(true);
    expect(isDocEdit("체크표에 아무것도 없어", prior)).toBe(true);
    expect(isDocEdit("새로 만들어 줘", prior)).toBe(false);
    expect(editNote("체크표에 아무것도 없어", prior)).toContain("HTML 전체");
  });
});

describe("write_document가 웹 문서를 같은 문서의 새 판으로 고친다", () => {
  const ctxFor = (userMessage, turnFacts = {}) => ({
    userMessage,
    turnFacts,
    priorDraft: true,
    priorDoc: priorDocFromHistory([webRow("성경 읽기 앱")]),
  });

  test("글 문서를 넘기면 한 번 돌려보내고, 다시 HTML을 넘기면 같은 이름의 2판이 된다", async () => {
    const turnFacts = {};
    const first = await writeDocument.handler(ctxFor("성경읽기 체크표가 있어야지", turnFacts), {
      title: "매일 성경",
      content: "# 매일 성경 체크표\n\n- [ ] 창세기 1장",
    });
    expect(first.redo).toBe(true);
    expect(first.draft).toBeUndefined();
    const second = await writeDocument.handler(ctxFor("성경읽기 체크표가 있어야지", turnFacts), {
      title: "성경 읽기 앱 (체크표 포함)",
      content: APP2,
    });
    expect(second.draft).toEqual({ kind: "document", title: "성경 읽기 앱", content: APP2, docType: WEB_DOC_TYPE, writeMode: "refine", version: 2 });
    expect(second.summary).toContain("2판으로 고쳤습니다");
  });

  test("새로 만들라는 말은 새 웹 문서다", async () => {
    const result = await writeDocument.handler(ctxFor("다른 앱을 새로 만들어 줘"), { title: "기도 노트", content: APP2 });
    expect(result.draft).toMatchObject({ title: "기도 노트", writeMode: "create" });
    expect(result.draft.version).toBeUndefined();
  });

  test("다시 봐도 글 문서이면 앱과 상관없는 새 문서로 받는다", async () => {
    const turnFacts = {};
    const args = { title: "가정통신문", content: "# 가정통신문\n\n다음 주 현장학습 안내" };
    const first = await writeDocument.handler(ctxFor("가정통신문도 써 줘", turnFacts), args);
    expect(first.redo).toBe(true);
    const second = await writeDocument.handler(ctxFor("가정통신문도 써 줘", turnFacts), args);
    expect(second.draft).toMatchObject({ title: "가정통신문", docType: "general", writeMode: "create" });
  });
});

// 2026-12-19 시험 서버: 고친 뒤에도 "성경읽기 체크표가 있어야해요"에 제목이 「[작성한 웹 문서「성경 읽기 앱 (웹 어플…」인
// 일반 문서가 생겼다. 모델이 기록 머리 줄 꼴을 그대로 제목·본문에 써서, 본문이 "<"로 시작하지 않았다.
describe("기록 머리 줄을 흉내 낸 제목·본문", () => {
  const head = "[작성한 웹 문서「성경 읽기 앱」. 실행하는 HTML 앱. 사용자 화면의 카드에 있는 버튼: 실행하기]";

  test("머리 줄을 떼고 이름·본문만 남긴다", () => {
    expect(unmarkDoc({ title: head, content: `${head}\n${APP2}` })).toEqual({ title: "성경 읽기 앱", content: APP2 });
    expect(unmarkDoc({ title: "가정통신문", content: "# 안내" })).toEqual({ title: "가정통신문", content: "# 안내" });
  });

  test("글 사이에 낀 페이지 코드 블록 하나는 새 판으로 찾는다", () => {
    expect(webPageIn(`체크표를 넣은 판입니다.\n\n\`\`\`html\n${APP2}\n\`\`\`\n\n실행해 보세요.`)).toBe(APP2);
    expect(webPageIn("# 안내문\n\n본문")).toBeNull();
  });

  test("write_document에 머리 줄째 넘겨도 같은 이름의 2판 웹 문서가 된다", async () => {
    const result = await writeDocument.handler(
      { userMessage: "성경읽기 체크표가 있어야해요", turnFacts: {}, priorDraft: true, priorDoc: priorDocFromHistory([webRow("성경 읽기 앱")]) },
      { title: head, content: `${head}\n${APP2}` }
    );
    expect(result.draft).toEqual({ kind: "document", title: "성경 읽기 앱", content: APP2, docType: WEB_DOC_TYPE, writeMode: "refine", version: 2 });
  });

  test("도구 없이 답에 머리 줄과 HTML을 썼으면 앞 웹 문서의 새 판 카드로 옮긴다", async () => {
    const step = POST_STEPS.find((one) => one.name === "inline-draft");
    const state = { result: { text: `${head}\n${APP2}`, draft: null } };
    const env = { input: { message: "성경읽기 체크표가 있어야해요", history: [webRow("성경 읽기 앱")] }, mode: "chat", schoolName: "" };
    const out = await step.run(state, env);
    expect(out.result.draft).toEqual({ kind: "document", title: "성경 읽기 앱", content: APP2, docType: WEB_DOC_TYPE, writeMode: "refine", version: 2 });
    expect(out.result.text).not.toContain("[작성한");
  });
});

