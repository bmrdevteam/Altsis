/**
 * 응답 초안 실행기(executeFormResponseDraftSkill) 특성 시험(#867).
 * #868이 이 실행기와 칸 병합을 고치기 전의 동작을 고정한다.
 * #867에서 test.failing으로 적어 둔 결함 2건은 #868에서 고쳐 일반 시험으로 바꿨다.
 */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeFormResponseDraftSkill } from "../../src/services/aiSkills.js";
import { logAIUsage } from "../../src/services/aiUsage.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { DOC_TEMPLATE, academy, approvalContext, goodReply } from "../fixtures/approvalForm.js";

const MARKERS = /<<<|>>>|\bEND_SLOT\b|\bSLOT\b|\(추론\)/;
const EMPTY_SLOTS = /\((?:작성|본문 작성|금액 작성)\)/;

const run = (context, message = "영수증 내용: 교재 24,300원, 12월 10일 문구사") =>
  executeFormResponseDraftSkill({
    academyId: "test",
    user: { _id: "u1", userId: "teacher01" },
    academy: academy(),
    season: null,
    school: null,
    context,
    message,
  });

const usage = (n) => ({ promptTokens: n, candidatesTokens: n, thoughtsTokens: 0, totalTokens: 2 * n });

/** 예전 응답이 표 안에 채워진 기안문(다듬기 화면에서 받는 현재 값). */
const filledOldDoc = () =>
  DOC_TEMPLATE.replace("| 제목 | (작성) |", "| 제목 | 옛 제목 |")
    .replace("| (본문 작성) |", "| 옛 본문 |")
    .replace("(금액 작성)", "1,000원");

/** 편집기에서 한 번 고친 옛 기안(#2481): 마크다운 표가 HTML 표로, 꾸밈·속성이 바뀐다. */
const EDITED_OLD_DOC = `<p><img src="https://example.com/logo.png" alt="logo"></p><table style="width: 100%"><colgroup><col style="width: 80px"><col></colgroup><tbody><tr><th colwidth="80"><p>수신</p></th><th><p>교장</p></th></tr><tr><td colwidth="80"><p>경유</p></td><td><p>교감</p></td></tr><tr><td><p>제목</p></td><td><p><strong>과학 동아리 실험 물품 구입</strong></p></td></tr></tbody></table><table><tbody><tr><th><p>본문</p></th></tr><tr><td><p>과학 동아리 실험에 쓸 비커 10개를 구입하고자 합니다.</p><p>아래와 같이 요청합니다.</p></td></tr></tbody></table><p>금액: 금30,000원</p>`;

beforeEach(() => fakeProvider.reset());

describe("① 정상: 모델 응답이 칸별 초안이 된다", () => {
  test("제목·기안문 표 안 칸·결재자·회람이 채워지고, 파일 칸은 초안에 없다", async () => {
    fakeProvider.reply(goodReply());
    const out = await run(approvalContext());
    const { byField } = out.draft;
    expect(out.draft).toMatchObject({ kind: "form-response", writeMode: "create", fillEmptyOnly: false });
    expect(Object.keys(byField).sort()).toEqual(["f-appr", "f-circ", "f-doc", "f-title"]);
    expect(byField["f-title"]).toBe("교재 구입 결재");
    expect(byField["f-doc"]).toContain("![logo](https://example.com/logo.png)");
    expect(byField["f-doc"]).toContain("| 제목 | 교재 구입 결재 |");
    expect(byField["f-doc"]).toContain("| 수업용 교재를 다음과 같이 구입하고자 합니다.  끝. |");
    expect(byField["f-doc"]).toContain("금액: 24,300원");
    expect(byField["f-doc"]).not.toMatch(MARKERS);
    expect(byField["f-doc"]).not.toMatch(EMPTY_SLOTS);
    expect(byField["f-appr"].steps[0]).toMatchObject({ mode: "pick", approver: { userId: "teacher01" } });
    expect(byField["f-circ"]).toEqual([{ user: "oid-2", userId: "teacher02", userName: "시험교사02" }]);
    expect(out.text).toBe("4개 필드 응답 초안을 만들었습니다. 문서 칸 「기안문」 작성 자리 3곳을 모두 채웠습니다.");
    expect(fakeProvider.calls).toHaveLength(1);
  });

  test("후보에 없는 결재자는 버리고 그 칸을 다시 받는다", async () => {
    fakeProvider
      .reply(goodReply().replace('"userId":"teacher01"', '"userId":"nobody"').replace('"user":"oid-1"', '"user":"oid-x"'))
      .reply(`<<<FIELD f-appr type=approval>>>
{"steps":[{"order":0,"label":"교감","approver":{"userId":"teacher01"}}]}
<<<END_FIELD>>>`);
    const out = await run(approvalContext());
    expect(fakeProvider.calls).toHaveLength(2);
    expect(fakeProvider.userText(1)).toContain("누락 필드 id: f-appr");
    expect(out.draft.byField["f-appr"].steps[0].approver.userId).toBe("teacher01");
  });
});

describe("② 프롬프트 계약", () => {
  test("작성 대상 칸·작성 칸 목록·작성 규칙·후보·요청이 들어가고, 파일·안내 칸은 대상이 아니다", async () => {
    fakeProvider.reply(goodReply());
    await run(approvalContext(), "교재 24,300원 결재 올려 줘");
    const prompt = fakeProvider.userText(0);
    for (const id of ["f-title", "f-doc", "f-appr", "f-circ"]) {
      expect(prompt).toContain(`- id=${id} |`);
    }
    expect(prompt).not.toContain("- id=f-file |");
    expect(prompt).not.toContain("- id=f-guide |");
    expect(prompt).toMatch(/writeSlots=\n1\. \(작성\) — 제목\n2\. \(본문 작성\)\n3\. \(금액 작성\)/);
    expect(prompt).toContain("## docResponse(기안문) 작성 칸 채우기 (필수)");
    expect(prompt).toContain("- file 필드는 출력하지 마세요.");
    expect(prompt).toContain("### 작성 안내\n영수증을 첨부하세요.");
    expect(prompt).toContain("시험교사01(teacher01) oid=oid-1");
    expect(prompt).toContain("## 응답자 요청\n교재 24,300원 결재 올려 줘");
    expect(prompt).toContain("제목: [시험] 지출 결재");
    const system = String(fakeProvider.calls[0].systemInstruction || "");
    expect(system).toContain("<<<FIELD <fieldId> type=...>>>");
  });

  test("새로 작성은 저장된 옛 응답이 아니라 양식 원본에서 시작한다(#851)", async () => {
    fakeProvider.reply(goodReply());
    await run(approvalContext({ currentResponses: { "f-doc": filledOldDoc() } }));
    const prompt = fakeProvider.userText(0);
    const base = prompt.match(/<<<BASE\n([\s\S]*?)\n>>>/)?.[1] || "";
    expect(base).toContain("| 제목 | (작성) |");
    expect(base).not.toContain("옛 제목");
  });
});

describe("③ 잘못된 응답·빈 응답·오류", () => {
  test("빈 응답이면 한 번 다시 묻고, 그래도 비면 502 빈 응답 오류", async () => {
    fakeProvider.reply("").reply("");
    await expect(run(approvalContext({ targetFieldIds: ["f-title"] }))).rejects.toMatchObject({
      status: 502,
      code: "AI_EMPTY_RESPONSE",
    });
    expect(fakeProvider.calls).toHaveLength(2);
  });

  test("칸이 글 칸 하나면 블록 없이 쓴 글도 그 칸 값으로 받는다", async () => {
    fakeProvider.reply("교재 구입 결재");
    const out = await run(approvalContext({ targetFieldIds: ["f-title"] }));
    expect(out.draft.byField).toEqual({ "f-title": "교재 구입 결재" });
  });

  test("형식을 못 읽는 응답이면 앞부분을 붙인 502 오류", async () => {
    fakeProvider.reply("초안입니다: 교재 구입").reply("다시 씁니다");
    await expect(run(approvalContext({ targetFieldIds: ["f-appr", "f-circ"] }))).rejects.toMatchObject({
      status: 502,
      message: expect.stringContaining("응답 초안 형식을 해석하지 못했습니다. 다시 시도해 주세요. (초안입니다: 교재 구입…)"),
    });
  });

  test("기안문 표를 통째로 다시 쓰면 슬롯 위반으로 다시 묻는다", async () => {
    fakeProvider
      .reply(`<<<FIELD f-doc type=docResponse>>>
<table><tr><td>수신</td><td>교장</td></tr><tr><td>제목</td><td>새 표</td></tr></table>
<<<END_FIELD>>>`)
      .reply(goodReply());
    const out = await run(approvalContext({ targetFieldIds: ["f-doc"] }));
    expect(fakeProvider.calls).toHaveLength(2);
    expect(fakeProvider.userText(1)).toContain("슬롯 위반 필드 id (표·양식 전체 재작성 금지, <<<SLOT …>>>/<<<END_SLOT>>> 만): f-doc");
    expect(out.draft.byField["f-doc"]).toContain("| 제목 | 교재 구입 결재 |");
  });

  test("제공자 오류는 오류 코드를 붙여 그대로 던지고 실패 사용량을 남긴다", async () => {
    fakeProvider.fail(Object.assign(new Error("boom"), { status: 401 }));
    await expect(run(approvalContext({ targetFieldIds: ["f-title"] }))).rejects.toMatchObject({
      status: 401,
      code: "AI_INVALID_API_KEY",
    });
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: false, errorCode: "AI_INVALID_API_KEY" }));
  });

  test("칸을 읽지 못한 요청과 내용 없는 새로 작성은 모델을 부르지 않고 400", async () => {
    await expect(run(approvalContext({ fields: [{ fieldId: "f-file", type: "file" }] }))).rejects.toMatchObject({ status: 400 });
    await expect(run(approvalContext(), "")).rejects.toMatchObject({
      status: 400,
      message: "초안에 쓸 정보를 입력하거나 파일을 첨부해 주세요.",
    });
    expect(fakeProvider.calls).toHaveLength(0);
  });

  test("닫는 표시를 빠뜨리거나 (추론)을 붙여도 내부 표시 없이 반영한다(#851)", async () => {
    fakeProvider.reply(`<<<FIELD f-doc type=docResponse>>>
<<<SLOT (작성)>>>
교재 구입 결재 (추론)
<<<END_SLOT>>>
<<<SLOT (본문 작성)>>>
본문입니다
<<<SLOT (금액 작성)>>>
24,300원
<<<END_SLOT>>>
<<<END_FIELD>>>`);
    const out = await run(approvalContext({ targetFieldIds: ["f-doc"] }));
    expect(out.draft.byField["f-doc"]).toContain("| 제목 | 교재 구입 결재 |");
    expect(out.draft.byField["f-doc"]).toContain("| 본문입니다  끝. |");
    expect(out.draft.byField["f-doc"]).not.toMatch(MARKERS);
  });
});

test("글 칸에 남은 내부 표시도 지운다(#868)", async () => {
  fakeProvider.reply(`<<<FIELD f-title type=text>>>
<<<SLOT (작성)>>>교재 구입 결재 (추론)<<<END_SLOT>>>
<<<END_FIELD>>>`);
  const out = await run(approvalContext({ targetFieldIds: ["f-title"] }));
  expect(out.draft.byField["f-title"]).not.toMatch(MARKERS);
  expect(out.draft.byField["f-title"]).toContain("교재 구입 결재");
});

describe("④ 사용량 합산", () => {
  test("다시 물은 호출까지 사용량을 더해 돌려주고 성공 기록에 남긴다", async () => {
    fakeProvider
      .reply(`<<<FIELD f-title type=text>>>
교재 구입 결재
<<<END_FIELD>>>`, usage(10))
      .reply(`<<<FIELD f-circ type=circulation>>>
[{"userId":"teacher02"}]
<<<END_FIELD>>>`, usage(5));
    const out = await run(approvalContext({ targetFieldIds: ["f-title", "f-circ"] }));
    expect(out.tokenUsage).toEqual({ promptTokens: 15, candidatesTokens: 15, thoughtsTokens: 0, totalTokens: 30 });
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: true, tokenUsage: out.tokenUsage }));
    expect(Object.keys(out.draft.byField).sort()).toEqual(["f-circ", "f-title"]);
  });
});

describe("기안문 칸별 채우기(#868)", () => {
  // 고치기 전: 다듬기에서 지금 응답을 바탕으로 빈칸을 추론해 「교감」「옛 제목」을 칸으로 잡았고,
  // 새 글이 표 줄 끝에 붙고 옛 제목·본문이 남았다.
  test("다듬기: 표 안 제목·본문이 새 값으로 바뀌고, 쓰지 않은 칸은 지금 값을 지킨다", async () => {
    fakeProvider.reply(`<<<FIELD f-doc type=docResponse>>>
<<<SLOT (작성)>>>
새 제목
<<<END_SLOT>>>
<<<SLOT (본문 작성)>>>
새 본문
<<<END_SLOT>>>
<<<END_FIELD>>>`);
    const out = await run(
      approvalContext({ writeMode: "refine", targetFieldIds: ["f-doc"], currentResponses: { "f-doc": filledOldDoc() } }),
      "제목은 새 제목, 본문은 새 본문으로 바꿔 줘"
    );
    const doc = out.draft.byField["f-doc"] || "";
    expect(doc).toContain("| 제목 | 새 제목 |");
    expect(doc).toContain("| 새 본문  끝. |");
    expect(doc).toContain("금액: 1,000원");
    expect(doc).not.toContain("옛 제목");
    expect(doc).not.toMatch(/\|[^|\n]*\|[^|\n]+$/m); // 표 줄 뒤에 글이 붙지 않는다
    expect(fakeProvider.calls).toHaveLength(1);
    expect(out.text).toBe("1개 필드에 양식 내용을 채웠습니다. 문서 칸 「기안문」 작성 자리 3곳을 모두 채웠습니다.");
  });

  test("다듬기 프롬프트는 양식 원본의 작성 칸에 지금 값을 붙여 보여 준다", async () => {
    fakeProvider.reply("<<<FIELD f-doc type=docResponse>>>\n<<<SLOT (작성)>>>\n새 제목\n<<<END_SLOT>>>\n<<<END_FIELD>>>");
    await run(
      approvalContext({ writeMode: "refine", targetFieldIds: ["f-doc"], currentResponses: { "f-doc": filledOldDoc() } }),
      "제목을 새 제목으로"
    );
    const prompt = fakeProvider.userText(0);
    expect(prompt).toContain("writeSlots=\n1. (작성) — 제목 — 지금 값: 옛 제목\n2. (본문 작성) — 지금 값: 옛 본문\n3. (금액 작성) — 지금 값: 1,000원");
    expect(prompt).not.toContain("(추론)");
    expect(prompt).toContain("쓰지 않은 칸은 지금 값이 그대로 남습니다.");
  });

  // 고치기 전(#2481): 맞추지 못한 지금 응답을 바탕으로 빈칸을 추론해 빈 「경유」 칸에 새 본문이 들어가고 옛 글이 남았다.
  test("양식과 골격이 다른 지금 응답도 양식 원본에서 시작하고, 옛 글은 참고로만 보인다", async () => {
    fakeProvider.reply(`<<<FIELD f-doc type=docResponse>>>
<<<SLOT (작성)>>>
새 제목
<<<END_SLOT>>>
<<<SLOT (본문 작성)>>>
새 본문
<<<END_SLOT>>>
<<<SLOT (금액 작성)>>>
5,000원
<<<END_SLOT>>>
<<<END_FIELD>>>`);
    const out = await run(
      approvalContext({ writeMode: "refine", targetFieldIds: ["f-doc"], currentResponses: { "f-doc": "# 전혀 다른 문서\n\n| 항목 | 값 |\n| --- | --- |\n| 이름 | |" } }),
      "다듬어 줘, 금액은 5,000원"
    );
    const prompt = fakeProvider.userText(0);
    expect(prompt).toContain("writeSlots=\n1. (작성) — 제목\n2. (본문 작성)\n3. (금액 작성)\n(지금 응답은 칸별로 읽지 못했습니다.");
    expect(prompt).not.toContain("(추론)");
    const doc = out.draft.byField["f-doc"];
    expect(doc).toContain("| 제목 | 새 제목 |");
    expect(doc).toContain("| 경유 | 교감 |");
    expect(doc).not.toContain("전혀 다른 문서");
  });

  // #2481: 편집기가 마크다운 표를 HTML 표로 다시 쓴 옛 기안. 옛 응답 위에 빈칸을 추론하면 새 글이 「경유」 칸에 들어갔다.
  test("편집기가 표를 HTML로 고친 옛 기안도 양식 칸에 맞춰 새 기안으로 바꾸고 옛 글을 남기지 않는다", async () => {
    fakeProvider.reply(`<<<FIELD f-doc type=docResponse>>>
<<<SLOT (작성)>>>
교실 책상 정리함 구입
<<<END_SLOT>>>
<<<SLOT (본문 작성)>>>
교실 책상 정리함 5개를 구입하고자 합니다.
<<<END_SLOT>>>
<<<SLOT (금액 작성)>>>
50,000원
<<<END_SLOT>>>
<<<END_FIELD>>>`);
    const out = await run(
      approvalContext({ writeMode: "refine", targetFieldIds: ["f-doc"], currentResponses: { "f-doc": EDITED_OLD_DOC } }),
      "이전 기안문을 참고해서 교실 책상 정리함 구입 기안을 써 줘. 정리함 5개, 금액은 50,000원"
    );
    expect(fakeProvider.userText(0)).toContain("1. (작성) — 제목 — 지금 값: 과학 동아리 실험 물품 구입");
    const doc = out.draft.byField["f-doc"];
    expect(doc).toContain("| 경유 | 교감 |");
    expect(doc).toContain("| 제목 | 교실 책상 정리함 구입 |");
    expect(doc).toContain("| 교실 책상 정리함 5개를 구입하고자 합니다.  끝. |");
    expect(doc).toContain("금액: 50,000원");
    expect(doc).not.toMatch(/과학 동아리|비커|30,000/);
  });

  // 고치기 전: 일부 칸만 채우면 「(본문 작성)」이 그대로 남았는데 다시 묻지 않고 다 만들었다고 했다.
  test("일부 칸만 채우면 빈 칸만 다시 묻고, 앞서 채운 칸은 지킨다", async () => {
    fakeProvider
      .reply(`<<<FIELD f-title type=text>>>
교재 구입 결재
<<<END_FIELD>>>
<<<FIELD f-doc type=docResponse>>>
<<<SLOT (작성)>>>
교재 구입 결재
<<<END_SLOT>>>
<<<END_FIELD>>>`)
      .reply(`<<<FIELD f-doc type=docResponse>>>
<<<SLOT (본문 작성)>>>
수업용 교재를 구입하고자 합니다.
<<<END_SLOT>>>
<<<SLOT (금액 작성)>>>
24,300원
<<<END_SLOT>>>
<<<END_FIELD>>>`);
    const out = await run(approvalContext({ targetFieldIds: ["f-title", "f-doc"] }));
    expect(fakeProvider.calls).toHaveLength(2);
    expect(fakeProvider.userText(1)).toContain("빈 작성 칸이 남은 필드: f-doc (본문 작성), (금액 작성)");
    const doc = out.draft.byField["f-doc"];
    expect(doc).toContain("| 제목 | 교재 구입 결재 |");
    expect(doc).toContain("| 수업용 교재를 구입하고자 합니다.  끝. |");
    expect(doc).toContain("금액: 24,300원");
    expect(doc).not.toMatch(EMPTY_SLOTS);
    expect(out.text).toBe("2개 필드 응답 초안을 만들었습니다. 문서 칸 「기안문」 작성 자리 3곳을 모두 채웠습니다.");
  });

  test("다시 물어도 빈 칸이 남으면 답에 채우지 못한 칸을 적는다", async () => {
    fakeProvider
      .reply(`<<<FIELD f-doc type=docResponse>>>
<<<SLOT (작성)>>>
교재 구입 결재
<<<END_SLOT>>>
<<<END_FIELD>>>`)
      .reply("");
    const out = await run(approvalContext({ targetFieldIds: ["f-doc"] }));
    expect(fakeProvider.calls).toHaveLength(2);
    expect(out.draft.byField["f-doc"]).toContain("| 제목 | 교재 구입 결재 |");
    expect(out.text).toBe(
      "1개 필드 응답 초안을 만들었습니다. 채우지 못한 칸: 「기안문」 (본문 작성), (금액 작성). 직접 채우거나 내용을 더 알려 주세요."
    );
  });
});
