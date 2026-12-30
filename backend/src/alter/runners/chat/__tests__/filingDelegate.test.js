/** 낼 양식이 정해진 말은 짧은 호출 한 번이 칸을 쓰고 확인 카드까지 낸다. 섞인 일이나 못 쓴 것은 예전처럼 에이전트가 한다. */
import { closingLine, findFiling, readFiling, writeFiling } from "../filingDelegate.js";
import { worldOf } from "../../../eval/live/worlds/index.js";

const worldCtx = (page = {}) => {
  const { context, deps } = worldOf("proposalAway");
  const user = { _id: "a".repeat(24), academyId: "acad", userId: "kim", userName: "김하늘", auth: "member" };
  return { user, academyId: "acad", school: { _id: "school" }, timeZone: "Asia/Seoul", now: new Date("2026-12-26T03:00:00Z"), pageContext: { ...context, ...page }, deps };
};

const ASK = "과학 실험 재료 구입 기안 올려 줘. 비커 10개에 개당 4,500원. 예산은 과학 교과활동비야. 부장은 이바다, 교감은 정나무로 해 줘.";
const NO_LINE = "과학 실험 재료 구입 기안 올려 줘. 비커 10개에 개당 4,500원. 예산은 과학 교과활동비야.";
const BODY = "1. 과학 실험 재료를 아래와 같이 구입하고자 합니다.\n| 품명 | 단가 | 개수 | 금액 |\n| 비커 | 4,500 | 10 | 45,000 |\n가. 예산 항목: 과학 교과활동비";
const reply = (body = BODY, extra = "<<<APPROVER 부장>>>\n이바다\n<<<APPROVER 교감/연구소장>>>\n정나무\n") => `<<<FILE>>>\n<<<PLAN>>>\n4,500×10=45,000\n<<<SLOT 제목>>>\n과학 실험 재료 구입\n<<<SLOT 본문>>>\n${body}\n${extra}<<<SAY>>>\n비커 10개를 45,000원에 사는 기안입니다.\n<<<END>>>`;
const turn = (message = ASK, more = {}) => ({ input: { message, history: [], ...more.input }, ctx: worldCtx(more.page) });
const says = (...texts) => {
  const seen = [];
  const complete = async (req) => {
    seen.push(req);
    return { text: texts[Math.min(seen.length, texts.length) - 1], usage: { totalTokens: 1 } };
  };
  return { complete, seen };
};
const run = async (prepared, ...texts) => {
  const filing = await findFiling({ prepared });
  const { complete, seen } = says(...texts);
  return { filing, seen, out: filing && (await writeFiling({ prepared, filing, complete })) };
};

test("답을 표지마다 읽는다. 첫 줄이 다르면 맡지 않는다", () => {
  const { act, input, say, leavesLine } = readFiling(reply(BODY, "<<<CIRCULATION>>>\n고등(회람), 한마루\n<<<LINE>>>\n둠\n"));
  expect([act, say, leavesLine]).toEqual(["file", "비커 10개를 45,000원에 사는 기안입니다.", true]);
  expect(input).toEqual({ document: [{ slot: "제목", value: "과학 실험 재료 구입" }, { slot: "본문", value: BODY }], circulation: ["고등(회람)", "한마루"] });
  expect(readFiling("<<<ASK>>>\n언제인가요?")).toEqual({ act: "ask", say: "언제인가요?" });
  expect(readFiling(reply().replace("<<<FILE>>>\n", "")).input).toEqual(readFiling(reply()).input); // 첫 표지를 빼먹은 답도 읽는다
  expect(readFiling("<<<PASS>>>\n<<<SLOT 제목>>>\n없음").act).toBe("pass");
  expect([readFiling("<<<PASS>>>").act, readFiling("그냥 쓴 글").act, readFiling("").act]).toEqual(["pass", "pass", "pass"]);
});

test("양식·규칙과 교사의 말만 주고 한 번에 받아 제출 카드를 낸다", async () => {
  const { out, seen } = await run(turn(), reply());
  expect(seen).toHaveLength(1);
  const sheet = seen[0].messages[0].content;
  expect(sheet).toContain("(본문작성)");
  expect(sheet.split("회람 「")).toHaveLength(2); // 회람 칸은 하나다(칸마다 되풀이했다)
  expect(out.confirmation.skillId).toBe("submit_form_response");
  expect(JSON.stringify(out.confirmation.details)).toContain("45,000");
  expect(out.text).toBe("비커 10개를 45,000원에 사는 기안입니다.\n\n확인 카드를 누르면 바로 제출되어 첫 결재자 이바다 님에게 갑니다.");
  expect(out.outcome.state).toBe("pending");
});

test("셈이 틀리면 까닭을 주고 다시 받는다. 끝내 안 되면 에이전트가 한다", async () => {
  const wrong = reply(BODY.replace("45,000", "54,000"));
  const fixed = await run(turn(), wrong, reply());
  expect(fixed.seen).toHaveLength(2);
  expect(fixed.seen[1].messages.at(-1).content).toContain("금액 셈이 맞지 않습니다");
  expect(fixed.out.confirmation).toBeTruthy();
  const lost = await run(turn(), wrong);
  expect([lost.seen.length, lost.out.text, lost.out.why]).toEqual([3, undefined, "no-card"]);
});

test("결재자를 모르면 임시 저장 카드와 함께 한 번 묻고, 비워 두라고 했으면 묻지 않는다", async () => {
  expect((await run(turn(NO_LINE), reply(BODY, ""))).out.text).toContain("결재자(부장, 교감/연구소장)는 누구로 할까요?");
  expect((await run(turn(NO_LINE), reply(BODY, ""))).out.text).toContain("후보는 이바다, 정나무, 한마루입니다"); // 고정된 결재자는 빼고
  const left = (await run(turn(NO_LINE), reply(BODY, "<<<LINE>>>\n둠\n"))).out.text;
  expect(left).toContain("결재선은 말씀대로 두었고");
  expect(left).not.toContain("누구로");
});

test("앞 카드를 고치는 말이면 그 값을 함께 준다. 카드가 없거나 다른 카드면 맡지 않는다", async () => {
  const history = [{ role: "user", content: ASK }, { role: "assistant", content: "카드로 냈습니다." }];
  const card = (toolName) => ({ openCard: { id: "c1", items: [{ toolName, input: { activity: "f".repeat(24), document: [{ slot: "본문", value: BODY }] } }] } });
  const fix = (page) => findFiling({ prepared: turn("비커는 8개로 줄여 줘.", { input: { history }, page }) });
  expect((await fix(card("submit_form_response"))).prior.document[0].value).toBe(BODY);
  expect(await fix(card("create_event"))).toBeNull();
  expect(await findFiling({ prepared: turn("오늘 일정 알려 줘", { input: { history }, page: card("submit_form_response") }) })).toBeNull();
  expect(await fix()).toBeNull();
});

test("기안 낱말이 없어도 학교 양식 이름을 말하며 신청해 달라면 그 양식을 찾는다", async () => {
  const { context, deps } = worldOf("requests");
  const ctx = { ...worldCtx(), pageContext: context, deps };
  const found = await findFiling({ prepared: { ctx, input: { message: "특별실 사용 신청해 줘. 시청각실, 2027년 4월 6일 오후 2시부터 3시 반까지, 학생 26명.", history: [] } } });
  expect(found.sheet).toContain("시청각실");
});

test("되물은 것에 답하면 처음 부탁과 합쳐 같은 양식에 쓴다", async () => {
  const { context, deps } = worldOf("requests");
  const at = (message, history) => ({ ctx: { ...worldCtx(), pageContext: context, deps }, input: { message, history } });
  const first = "출장 신청서 내 줘. 2027년 3월 25일 하루, 강릉 해람중학교 수업 나눔 참관. 자가용으로 갈 거야.";
  const { out } = await run(at(first, []), "<<<ASK>>>\n자가용을 쓰는 까닭을 알려 주세요.");
  expect(out.confirmation).toBeUndefined();
  const next = await run(at("수업 자료 상자가 많아서.", [{ role: "user", content: first }, { role: "assistant", content: out.text }]), "<<<PASS>>>");
  expect(next.filing.sheet).toContain("출장 신청서");
  expect(next.seen[0].messages[0].content).toContain(`교사의 말:\n${first}\n수업 자료 상자가 많아서.`);
});

test.each([
  ["낼 일이 아닌 말", turn("오늘 급식 뭐야?")],
  ["템플릿을 말함", turn("구입 품의 템플릿으로 기안 써 줘")],
  ["첨부가 있음", turn(ASK, { input: { attachments: [{ name: "a.pdf" }] } })],
])("%s이면 맡지 않는다", async (_name, prepared) => {
  expect(await findFiling({ prepared })).toBeNull();
});

test("꼭 채울 칸을 모르면 그 칸만 비운 임시 저장 카드를 내고 묻는다. 앞 카드의 저장 표시는 옮기지 않는다", async () => {
  const { context, deps } = worldOf("requests");
  const ctx = { ...worldCtx(), pageContext: context, deps };
  const written = "<<<FILE>>>\n<<<ANSWER 출장 목적>>>\n수업 나눔 참관\n<<<ANSWER 출장지>>>\n해람중학교\n<<<ANSWER 시작일>>>\n2027-03-25\n<<<ANSWER 종료일>>>\n2027-03-25\n<<<ANSWER 교통수단>>>\n자가용\n<<<BLANK>>>\n자가용을 쓰는 까닭\n<<<SAY>>>\n출장 신청입니다.";
  const { out } = await run({ ctx, input: { message: "출장 신청서 내 줘. 2027년 3월 25일 강릉 해람중학교 수업 나눔 참관. 자가용.", history: [] } }, written);
  expect(out.confirmation.summary).toContain("임시 저장");
  expect(out.text).toContain("「자가용을 쓰는 까닭」 칸은 말씀이 없어 비웠습니다");
  expect(out.text).not.toContain("공문 파일"); // 꼭 넣을 파일이 아니다
  const card = { openCard: { id: "c1", items: [{ toolName: "submit_form_response", input: { activity: "1".repeat(24), draft: true, answers: [{ question: "출장지", answer: "해람중학교" }] } }] } };
  const prepared = { ctx: { ...ctx, pageContext: { ...context, ...card } }, input: { message: "수업 자료 상자가 많아서.", history: [{ role: "user", content: "출장 신청서 내 줘." }, { role: "assistant", content: out.text }] } };
  const next = await run(prepared, "<<<PASS>>>");
  expect(next.seen[0].messages[0].content).toContain("<<<ANSWER 출장지>>>\n해람중학교");
  expect(next.seen[0].messages[0].content).not.toContain("<<<DRAFT>>>");
});

test("파일을 붙일 칸이 남았으면 그 칸만 알린다", () => {
  expect(closingLine({ card: { draft: true, files: ["첨부 파일"] } })).toContain("「첨부 파일」 칸은 저장한 뒤");
  expect(closingLine({ card: {} })).toBe("확인 카드를 누르면 바로 제출됩니다.");
});
