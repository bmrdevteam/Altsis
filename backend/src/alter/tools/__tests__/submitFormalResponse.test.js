import { cardDetails } from "../../core/confirmation.js";
import submitFormResponse from "../defs/submitFormResponse.tool.js";
import { draftDayLine, heldDraftDay, saidDatesNote } from "../lib/saidDates.js";
import { expectCardSaid } from "./helpers/cardSaid.js";
import { PEOPLE, proposalForm } from "../../eval/live/worlds/proposalForm.js";

const form = proposalForm();
const board = { _id: "b".repeat(24), name: "결재 보드", schoolId: "s1", isActive: true };
const user = { _id: "a".repeat(24), academyId: "acad", userId: "kim", userName: "김하늘", auth: "member" };
const all = Object.values(PEOPLE);

const ctx = (deps = {}, theForm = form) => ({
  user,
  academyId: "acad",
  school: { _id: "school" },
  timeZone: "Asia/Seoul",
  now: new Date("2026-12-26T03:00:00Z"),
  pageContext: { boardId: board._id, formId: form._id, pageType: "activity" },
  deps: {
    respondFormById: async () => theForm,
    respondSchoolForms: async () => [theForm],
    respondBoard: async () => board,
    respondRole: async () => "teacher",
    respondMyRows: async () => [],
    respondLastRow: async () => null,
    respondCandidates: async () => ({ approval: all, circulation: all }),
    writingRules: async () => ({ title: "공문서 작성법", text: "제목은 핵심 단어로" }),
    ...deps,
  },
});

const BODY = "1. 관련: 교육과정운영계획(2026. 3. 2.)\n2. 실험 재료를 아래와 같이 구입하고자 합니다.\n| 품명 | 단가 | 개수 | 금액 |\n| 비커 | 4,500 | 10 | 45,000 |\n가. 예산 항목: 과학 교과활동";
const filled = { document: [{ slot: "제목", value: "과학 실험 재료 구입" }, { slot: "본문", value: BODY }] };
const line = [{ step: "부장", person: "이바다" }, { step: "교감", person: "정나무" }];

describe("기안문·결재 양식에 채워 내기", () => {
  test("값 없이 부르면 자리·결재선·지난번 결재자·학교 작성 규칙을 준다", async () => {
    const out = await submitFormResponse.propose(ctx({ respondLastRow: async () => ({ data: { line: { steps: [{ label: "부장", approver: PEOPLE.head }] } } }) }), {});
    expect(out.read).toBe(true);
    for (const word of ["(본문작성)", "부장(지정할 자리)", "교장 박교장(고정)", "지난번 내 결재선: 부장 이바다", "「고등 교무부」", "제목은 핵심 단어로"]) expect(out.summary).toContain(word);
  });

  test("값을 주면 채운 내용과 결재선을 카드에 보이고, 결재자는 아이디로 적는다", async () => {
    const out = await submitFormResponse.propose(ctx(), { ...filled, approvers: line });
    expectCardSaid(out, "submit_form_response");
    const shown = Object.fromEntries(out.card.fields.map((field) => [field.label, field.value]));
    expect(shown["제목"]).toBe("과학 실험 재료 구입");
    expect(shown["본문"]).toContain("과학 교과활동  끝.");
    expect(shown["결재선"]).toBe("부장 이바다 → 교감/연구소장 정나무 → 교육지원실장 최실장 → 교장 박교장");
    expect(shown["담당자"]).toBe("김하늘");
    expect(out.input.approvers).toEqual([{ step: "부장", person: "lee" }, { step: "교감/연구소장", person: "jung" }]);
    expect(out.input.draft).toBeUndefined();
  });

  test("비어 있는 본문·모르는 결재자는 말없이 넘기지 않고 묻게 한다", async () => {
    expect((await submitFormResponse.propose(ctx(), { document: [filled.document[0]], approvers: line })).summary).toContain("「본문」");
    expect((await submitFormResponse.propose(ctx(), { ...filled, approvers: [{ step: "부장", person: "없는사람" }] })).summary).toContain("결재 후보에서");
  });

  test("회람 후보에 없는 이름은 빼고 카드를 낸다(첫 품의서가 세 번 튕겨 카드 없이 끝났다)", async () => {
    const out = await submitFormResponse.propose(ctx(), { ...filled, approvers: line, circulation: ["지출/물품구매회람", "윤덕희", "고등(회람)"] });
    expect(out.error).toBeUndefined();
    const shown = Object.fromEntries(out.card.fields.map((field) => [field.label, field.value]));
    expect(shown["회람"]).toBeTruthy();
    expect(JSON.stringify(shown)).not.toContain("윤덕희");
    expect(JSON.stringify(out)).toContain("뺀 이름: 「지출/물품구매회람」, 「윤덕희」");
  });

  test("금액이 맞지 않으면 카드를 내지 않는다", async () => {
    const out = await submitFormResponse.propose(ctx(), { document: [filled.document[0], { slot: "본문", value: BODY.replace("45,000", "54,000") }], approvers: line });
    expect([out.error, out.summary.includes("45,000")]).toEqual(["INVALID_INPUT", true]);
  });

  test("붙임이 있다고 쓰면 파일을 붙일 수 있게 임시 저장으로 낸다", async () => {
    const out = await submitFormResponse.propose(ctx(), { document: [filled.document[0], { slot: "본문", value: `${BODY}\n붙임  견적서 1부.` }], approvers: line });
    expect(out.input.draft).toBe(true);
    expect(out.card.note).toContain("첨부 파일");
  });

  test("누르면 화면과 같은 저장으로 내고, 결재 값은 결재선 전체다", async () => {
    const saved = [];
    const save = (kind) => async (req, res) => {
      saved.push([kind, req.body]);
      return res.status(200).send({ row: { _id: "r1" } });
    };
    const deps = { sheetRowControllers: { create: save("create"), saveDraft: save("draft") } };
    const plan = await submitFormResponse.propose(ctx(deps), { ...filled, approvers: line, circulation: ["고등(회람)"] });
    const done = await submitFormResponse.commit(ctx(deps), plan.input);
    const [kind, body] = saved[0];
    expect([kind, done.summary.includes("이바다")]).toEqual(["create", true]);
    expect(body.data.title).toBe("과학 실험 재료 구입");
    expect(body.data.doc).not.toContain("홍길동");
    expect(body.data.line.steps.map((step) => [step.mode, step.approver.userId])).toEqual([["pick", "lee"], ["pick", "jung"], ["fixed", "choi"], ["fixed", "park"]]);
    expect(body.data.circ.map((one) => one.userId)).toEqual(["han", "lee"]);
    await submitFormResponse.commit(ctx(deps), { ...plan.input, draft: true });
    expect(saved[1][0]).toBe("draft");
  });

  test("결재선 묶음을 고르면 묶음의 순서와 이름으로 결재선이 바뀐다", async () => {
    const out = await submitFormResponse.propose(ctx(), { ...filled, approvalGroup: "고등 교무부" });
    expect(out.card.fields.find((field) => field.label === "결재선").value).toBe("부장 이바다 → 교감 정나무");
  });
});

describe("결재자는 사용자가 정한다(tools/lib/formalSaid.js)", () => {
  const say = (message, extra = {}) => ({ ...ctx(), userMessage: message, ...extra });
  const lineOf = (out) => out.card.fields.find((field) => field.label === "결재선")?.value;

  test("말한 결재자를 모델이 빠뜨리면 코드가 넣는다. 미지정으로 두라고 했으면 비워 둔다(forms20 tf-recalc)", async () => {
    const both = "부장 이바다 → 교감/연구소장 정나무";
    expect(lineOf(await submitFormResponse.propose(say("특강 기안 올려 줘. 부장은 이바다, 교감은 정나무로 해 줘"), filled))).toContain(both);
    expect(lineOf(await submitFormResponse.propose(say("강사료만 다시 계산해 줘", { heard: "부장은 이바다, 교감은 정나무로 해 줘", userHeard: "부장은 이바다, 교감은 정나무로 해 줘" }), filled))).toContain(both);
    expect(lineOf(await submitFormResponse.propose(say("부장과 교감은 미지정으로 둬", { heard: "부장은 이바다, 교감은 정나무로 해 줘", userHeard: "부장은 이바다, 교감은 정나무로 해 줘" }), filled))).toContain("부장 (미지정) → 교감/연구소장 (미지정)");
  });

  test("「결재선은 비워 둬」라고 했으면 누구로 할지 다시 묻지 않는다(#2847 57·58묶음)", async () => {
    for (const turn of [say("품의서 써 줘. 결재선은 비워 둬."), say("품의서 써 줘. 결재선은 따로 지정하지 않을게."), say("앞치마는 빼 줘", { heard: "품의서 써 줘. 결재선은 비워 둬." })]) expect(JSON.stringify(await submitFormResponse.propose(turn, filled))).toContain("누구로 할지 다시 묻지 말고");
    expect(JSON.stringify(await submitFormResponse.propose(say("품의서 써 줘. 비고 칸은 비워 둬."), filled))).toContain("누구로 할지 한 번만 물으세요");
    const left = JSON.stringify(await submitFormResponse.propose(say("품의서 써 줘. 결재선은 그냥 두세요."), filled));
    expect(left).toContain("「결재선은 그냥 두세요」라고 이미 말했습니다");
    expect(left).toContain("「결재선은 말씀대로 두었고, 비어 있는 자리(부장, 교감/연구소장)가 있어 임시 저장 카드입니다.」"); // 적을 문장을 그대로 준다(69묶음)
    expect(left).not.toContain("한 번만 물으세요"); // 묻지 말라면서 묻는 안내를 함께 주지 않는다(64묶음)
    expect(JSON.stringify(await submitFormResponse.propose(say("품의서 써 줘."), filled))).not.toContain("이미 말했습니다");
  });

  test("이름이 앞에 온 말과 Alter의 앞 답을 뒤바꿔 읽지 않는다(forms21 tf-purchase-fix에서 정나무가 부장이 됐다)", async () => {
    const both = "부장 이바다 → 교감/연구소장 정나무";
    for (const text of ["이바다 부장, 정나무 교감으로 기안 올려 줘", "이바다 부장 → 정나무 교감"]) expect(lineOf(await submitFormResponse.propose(say(text), filled))).toContain(both);
    expect(lineOf(await submitFormResponse.propose(say("이바다 부장 정나무 교감"), filled))).not.toContain("부장 정나무");
    const next = say("교감 결재는 한마루로 바꿔 줘", { heard: "부장은 이바다, 교감은 정나무로 해 줘\n결재선: 이바다 부장 → 정나무 교감", userHeard: "부장은 이바다, 교감은 정나무로 해 줘" });
    expect(lineOf(await submitFormResponse.propose(next, filled))).toContain("부장 이바다 → 교감/연구소장 한마루");
  });

  test("결재자를 듣지 못했으면 비워 둔 채 쓴 기안을 임시 저장 카드로 먼저 낸다(#2883)", async () => {
    for (const given of [filled, { ...filled, approvers: line }, { ...filled, approvalGroup: "고등 교무부" }]) {
      const out = await submitFormResponse.propose(say("복사용지 구입 기안 올려 줘"), given);
      expect(lineOf(out)).toBe("부장 (미지정) → 교감/연구소장 (미지정) → 교육지원실장 최실장 → 교장 박교장");
      expect(out.card.note).toContain("제출하지 않습니다");
      expect(out.card.note).toContain("결재 부장, 결재 교감/연구소장");
      expect(JSON.stringify(out)).toContain("누구로 할지 한 번만 물으세요");
      const saved = [];
      const save = (kind) => async (req, res) => (saved.push(kind), res.status(200).send({ row: { _id: "r1" } }));
      await submitFormResponse.commit(ctx({ sheetRowControllers: { create: save("create"), saveDraft: save("draft") } }), out.input);
      expect(saved).toEqual(["draft"]);
      // 결재자를 넣어 고치면 제출 카드가 된다.
      const next = await submitFormResponse.propose(say("부장은 이바다, 교감은 정나무로 해 줘"), { ...out.input, approvers: line });
      expect([next.input.draft, next.card.note.includes("누르면 제출")]).toEqual([undefined, true]);
    }
  });

  test("「알아서 정해 줘」로 맡기면 고른 결재자로 제출 카드를 낸다", async () => {
    const out = await submitFormResponse.propose(say("알아서 정해 주세요", { decideForMe: true }), { ...filled, approvers: line });
    expect(lineOf(out)).toContain("부장 이바다 → 교감/연구소장 정나무");
    expect(out.input.draft).toBeUndefined();
  });

  test("결재 후보가 아닌 사람이 든 묶음은 보기로 내지 않는다", async () => {
    const few = { respondCandidates: async () => ({ approval: all.filter((one) => one.userId !== "jung"), circulation: all }) };
    const sheet = await submitFormResponse.propose(ctx(few), {});
    expect(sheet.summary).toMatch(/지금 쓸 수 없는 묶음[^\n]*「고등 교무부」/);
    expect(sheet.summary).not.toContain("결재선 묶음(approvalGroup): 「고등 교무부」");
  });

  test("지난번 결재선은 다시 말하지 않아도 쓴다", async () => {
    // 지난번 결재선은 쓴다.
    const steps = [{ label: "부장", approver: PEOPLE.head }, { label: "교감", approver: PEOPLE.vice }];
    const again = { ...say("복사용지 구입 기안 올려 줘"), deps: ctx({ respondLastRow: async () => ({ data: { line: { steps } } }) }).deps };
    expect((await submitFormResponse.propose(again, { ...filled, approvers: line })).error).toBeUndefined();
  });

  test("사람을 말했는데 묶음으로 넘기면 양식의 결재선에 넣어 고정 결재자가 빠지지 않는다", async () => {
    const out = await submitFormResponse.propose(say("부장은 이바다, 교감은 정나무로 해 줘"), { ...filled, approvalGroup: "고등 교무부" });
    expect(lineOf(out)).toBe("부장 이바다 → 교감/연구소장 정나무 → 교육지원실장 최실장 → 교장 박교장");
    expect(out.input.approvalGroup).toBeUndefined();
  });

  test("묶음 이름을 말하면 그 묶음을 쓰고 빠지는 고정 결재자를 알린다", async () => {
    const out = await submitFormResponse.propose(say("결재선은 고등 교무부 묶음으로"), { ...filled, approvalGroup: "고등 교무부" });
    expect(lineOf(out)).toBe("부장 이바다 → 교감 정나무");
    expect(out.card.note).toContain("고정 결재자가 빠집니다: 교육지원실장 최실장, 교장 박교장");
  });

  test("문서의 교감 자리에만 새 이름을 써도 결재선이 함께 바뀐다", async () => {
    const before = { ...filled, activity: form._id, approvers: [{ step: "부장", person: "lee" }, { step: "교감/연구소장", person: "jung" }] };
    const open = { id: "c1", items: [{ toolName: "submit_form_response", input: before }] };
    const turn = say("교감 결재는 한마루로 바꿔 줘", { pageContext: { ...ctx().pageContext, openCard: open } });
    const out = await submitFormResponse.propose(turn, { ...before, document: [...filled.document, { slot: "교감", value: "한마루" }] });
    expect(lineOf(out)).toBe("부장 이바다 → 교감/연구소장 한마루 → 교육지원실장 최실장 → 교장 박교장");
    expect(out.card.fields.find((field) => field.label === "교감").value).toBe("한마루");
  });

  test("빈 자리 값은 비워 둔 것으로 보고, 본문은 카드에 전부 보인다", async () => {
    const out = await submitFormResponse.propose(say("부장 이바다 교감 정나무"), { ...filled, document: [...filled.document, { slot: "경유", value: "" }], approvers: line });
    const body = out.card.fields.find((field) => field.label === "본문");
    expect(body).toMatchObject({ long: true });
    expect(cardDetails([out.card])[0].fields.find((field) => field.label === "본문").value).toMatch(/\n[\s\S]*끝\.$/);
  });

  test("묶음 이름을 말하면 모델이 사람들을 하나씩 넘겨도 묻지 않고 그 묶음을 쓴다", async () => {
    const asked = say("결재선은 고등 교무부 묶음으로 하고 고등(회람) 묶음에 회람해 줘");
    for (const given of [{ approvers: line }, { approvers: line, approvalGroup: "고등 교무부" }]) {
      const out = await submitFormResponse.propose(asked, { ...filled, ...given, circulation: ["고등(회람)"] });
      expect([out.error, lineOf(out), out.input.approvalGroup]).toEqual([undefined, "부장 이바다 → 교감 정나무", "고등 교무부"]);
    }
  });

  test("「null」 묶음은 없는 것으로 본다", async () => {
    const out = await submitFormResponse.propose(say("부장 이바다 교감 정나무"), { ...filled, approvers: line, approvalGroup: "null" });
    expect(out.error).toBeUndefined();
  });

  test("같은 기안을 다시 부르면 같은 대상이라 앞 카드를 바꾼다(두 번 제출되지 않는다)", async () => {
    const turn = say("부장 이바다 교감 정나무");
    const first = await submitFormResponse.propose(turn, { ...filled, approvers: line });
    const again = await submitFormResponse.propose(turn, { ...filled, document: [filled.document[0], { slot: "본문", value: `귀 기관의 무궁한 발전을 기원합니다.\n${BODY}` }], approvers: line });
    expect(first.target).toBeTruthy();
    expect(again.target).toBe(first.target);
    expect(first.followUp).toContain("바로 제출");
  });

  test("카드에 실제로 든 결재선과 빠진 고정 결재자, 뺀 열을 모델에게 알린다", async () => {
    const table = "| 품명 | 규격 | 금액 |\n|---|---|---|\n| 비커 | 정보 없음 | 45,000원 |";
    const out = await submitFormResponse.propose(say("결재선은 고등 교무부 묶음으로 해 줘"), { ...filled, document: [filled.document[0], { slot: "본문", value: table }], approvalGroup: "고등 교무부" });
    expect(out.followUp).toContain("결재선 전부: 「부장 이바다 → 교감 정나무」");
    expect(out.followUp).toMatch(/고정 결재자.*박교장.*빠졌/);
    expect(out.followUp).toContain("표 열(규격)은 자동으로 빠져");
    expect(JSON.stringify(out.card)).not.toContain("정보 없음");
  });
});

describe("사용자가 말한 날짜(tools/lib/saidDates.js)", () => {
  const body = (text) => ({ document: [filled.document[0], { slot: "본문", value: `${BODY}\n${text}` }], approvers: line });
  const turn = (message) => ({ ...ctx(), userMessage: `${message} 부장은 이바다, 교감은 정나무`, turnFacts: {} });

  test("기안에 없으면 한 번 돌려보내고, 다시 부르면 카드를 낸다", async () => {
    const mine = turn("2027년 7월 14일 특강 운영 기안 올려 줘.");
    const first = await submitFormResponse.propose(mine, body("일시: (추후 안내)"));
    expect([first.redo, first.summary.includes("7월 14일")]).toEqual([true, true]);
    expect((await submitFormResponse.propose(mine, body("일시: (추후 안내)"))).card).toBeDefined();
  });
  test("말한 기안일은 본문 첫 줄에 코드가 넣고, 저장할 값에도 남긴다(#2847 50·52·53묶음)", async () => {
    const out = await submitFormResponse.propose(turn("환기 팬 품의서 써 줘. 기안일은 2027년 10월 18일(월)이야."), body(""));
    expect(out.redo).toBeUndefined();
    expect(Object.fromEntries(out.card.fields.map((field) => [field.label, field.value]))["본문"]).toMatch(/^기안일: 2027\. 10\. 18\.\(월\)/);
    expect(out.input.document[1].value).toContain("기안일: 2027. 10. 18.(월)");
    const once = await submitFormResponse.propose(turn("기안일은 2027년 10월 18일(월)이야. 품의서 써 줘."), body("기안일: 2027. 10. 18.(월)"));
    expect(once.input.document[1].value.split("기안일").length).toBe(2);
    expect(draftDayLine("기안일은 빼 줘", "기안일은 2027년 10월 18일(월)")).toBe("");
  });
  test("납품 날짜는 답이 아니라 칸에 적게 한다(chain ch-01a)", () => {
    expect(saidDatesNote("탁구채 품의서 써 줘. 납품은 2027년 3월 12일까지")).toContain("납품 기한:");
    expect(saidDatesNote("2027년 7월 14일 특강 운영 기안 올려 줘")).not.toContain("납품");
  });
  test("다른 꼴로 적었거나 날짜를 말하지 않았으면 두어 둔다", async () => {
    expect((await submitFormResponse.propose(turn("2027년 7월 14일 특강 운영 기안 올려 줘."), body("일시: 2027. 7. 14.(수)"))).card).toBeDefined();
    expect((await submitFormResponse.propose(turn("비커 10개, 개당 4,500원. 3-4반 실험 기안 올려 줘."), body(""))).card).toBeDefined();
  });
  test("턴 앞에 말한 날짜를 알려 주고, 이번 턴에 카드를 이미 냈으면 돌려보내지 않는다", async () => {
    expect(saidDatesNote("2027년 7월 14일 특강 운영 기안 올려 줘")).toContain("7월 14일:");
    expect(saidDatesNote("비커 10개 구입 기안 올려 줘")).toBe("");
    const mine = { ...turn("2027년 7월 14일 특강 운영 기안 올려 줘."), turnFacts: {} };
    expect((await submitFormResponse.propose(mine, body("일시: 2027. 7. 14.(수)"))).card).toBeDefined();
    expect((await submitFormResponse.propose(mine, body("일시: (추후 안내)"))).card).toBeDefined();
  });
});

test("앞에서 정한 기안일은 다시 말하지 않아도 이어진다", () => {
  const heard = "품의서 써 줘. 기안일은 2027-05-10(월). 납품은 2027-05-14까지.\n- **기안일:** 2027. 5. 10.(월)";
  expect(heldDraftDay("세단기는 빼 줘", heard)).toBe("5-10");
  expect(heldDraftDay("기안일은 2027-05-12로 바꿔 줘", heard)).toBe("");
  expect(heldDraftDay("세단기는 빼 줘", "비커 10개 구입 기안 올려 줘")).toBe("");
  expect(saidDatesNote("필터 교체 품의서. 기안일은 2027-03-02(화)")).toContain("일시로 바꾸지 말고");
  expect(saidDatesNote("2027년 7월 14일 특강 운영 기안 올려 줘")).not.toContain("시행일 칸");
});
