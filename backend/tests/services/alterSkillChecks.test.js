import { checkSkillDraft, screenEvidence } from "../../src/services/alterSkillChecks.js";

const academy = { aiProvider: "openai", aiModel: "gpt-4o-mini", aiApiKey: "sk-test" };
const user = { _id: "u1", userId: "t1", userName: "교사" };
const env = (message, context = {}) => ({ academyId: "test", academy, user, school: { schoolName: "시험중" }, context, message });

const deps = (reply) => {
  const calls = [];
  return {
    calls,
    generateText: async (req) => {
      calls.push(req);
      return { text: reply, tokenUsage: { promptTokens: 100, candidatesTokens: 20, totalTokens: 120 } };
    },
    logAIUsage: () => {},
  };
};

describe("스킬 공통 검사 층(계획 5단계)", () => {
  test("검토할 본문이 없는 초안(응답 칸·학습계획서)은 그대로", async () => {
    const result = { skill: "form-response-draft", text: "응답 초안", draft: { kind: "form-response", byField: { a: "값" } }, tokenUsage: { totalTokens: 10 } };
    const d = deps("{}");
    expect(await checkSkillDraft(env("기안 써 줘"), result, d)).toBe(result);
    expect(d.calls).toHaveLength(0);
  });

  test("활동 초안에 섞인 한자 낱말을 고치고, 외국어 문항은 두고, 정답은 보기와 어긋나지 않는다", async () => {
    const draft = (fields) => ({ kind: "activity", writeMode: "create", title: "보고서 쓰기", fields });
    const run = async (message, fields, reply) => {
      const d = deps(reply);
      return [(await checkSkillDraft(env(message), { skill: "activity-draft", text: "", draft: draft(fields), tokenUsage: null }, d)).draft.fields, d.calls.length];
    };
    const slip = [{ _id: "a", type: "textarea", label: "구성을 대体로 갖추었나요?" }];
    expect(await run("보고서 활동", slip, "보고서 쓰기\n구성을 대체로 갖추었나요?")).toEqual([[{ ...slip[0], label: "구성을 대체로 갖추었나요?" }], 1]);
    const foreign = [{ _id: "a", type: "radio", label: "아침 인사로 알맞은 말은 무엇인가요?", options: ["おはよう", "こんばんは", "さようなら"], correctAnswer: "おはよう" }];
    expect(await run("인사말 퀴즈", foreign, "x")).toEqual([foreign, 0]);
    const quiz = [{ _id: "a", type: "radio", label: "알맞은 것을 고르세요. 바른 답은 하나입니다.", options: ["단元", "학기"], correctAnswer: "단元" }];
    expect((await run("퀴즈", quiz, "보고서 쓰기\n알맞은 것을 고르세요. 바른 답은 하나입니다.\n단원\n학기\n단위"))[0]).toEqual(quiz);
  });

  test("요청에 없는 날짜를 쓴 문서는 검토로 고치고, 검토 비용을 이 턴에 더한다", async () => {
    const content = "# 진로 설명회 안내\n\n학부모님께 알려 드립니다. 진로 설명회를 12월 30일 오후 2시에 강당에서 엽니다. 신청은 12월 26일까지 담임 선생님께 문자로 해 주세요. 참가비는 5,000원입니다.";
    const fixed = content.replace(" 참가비는 5,000원입니다.", "");
    const d = deps(JSON.stringify({ fixes: 1, notes: ["참가비 지움"], content: fixed }));
    const result = { skill: "document-draft", text: "안내문 초안", draft: { kind: "document", title: "진로 설명회 안내", content }, tokenUsage: { totalTokens: 1000 } };
    const out = await checkSkillDraft({ ...env("진로 설명회 안내문 써 줘. 12월 30일 오후 2시 강당, 신청은 12월 26일까지 담임에게 문자로"), now: new Date("2026-12-20T03:00:00Z") }, result, d);
    expect(d.calls).toHaveLength(1);
    // 에이전트 초안과 같은 손질: 날짜에 그해 달력의 요일이 붙는다.
    expect(out.draft.content).toBe(fixed.replace("12월 30일 ", "12월 30일(수) ").replace("12월 26일까지", "12월 26일(토)까지"));
    expect(out.tokenUsage.totalTokens).toBe(1120);
  });

  test("주말 날짜를 답에서 짚고, 사용자가 주말이라고 말했으면 짚지 않는다", async () => {
    const content = "# 학년 협의 회의록\n\n겨울방학 과제는 독서 두 권으로 통일합니다. 방학식은 2027년 1월 9일(토) 3교시 후에 합니다.\n\n## 결정 사항\n\n- 겨울방학 과제는 학년 전체가 같은 기준으로 냅니다.\n- 독서 두 권을 읽고 기록을 남기는 것으로 합니다.\n- 방학식은 3교시 수업을 마친 뒤에 시작합니다.";
    const run = (message) => checkSkillDraft({ ...env(message), now: new Date("2026-12-26T03:00:00Z") }, { skill: "document-draft", text: "만들었습니다.", draft: { kind: "document", writeMode: "create", title: "학년 협의 회의록", content }, tokenUsage: null }, deps('{"fixes":0}'));
    expect((await run("학년 협의 회의록 써 줘. 겨울방학 과제 독서 두 권으로 통일. 방학식 1월 9일 3교시 후")).text).toContain("주말에 잡힌 날짜");
    expect((await run("학년 협의 회의록 써 줘. 겨울방학 과제 독서 두 권으로 통일. 방학식 1월 9일 토요일 3교시 후")).text).toBe("만들었습니다.");
  });

  test("에이전트 초안과 같이 틀린 요일을 고치고, 틀린 합계는 검토에 넘기고 남으면 알린다", async () => {
    const table = "| 품명 | 수량 | 단가 | 금액 |\n|---|---|---|---|\n| 비커 | 2 | 1,000원 | 3,000원 |";
    const content = `# 실험 준비물 정리\n\n2027년 1월 4일(화)까지 준비합니다. 과학실에서 쓸 비커 2개를 1,000원에 삽니다.\n\n${table}`;
    const request = `1월 4일까지 비커 2개 1,000원에 사는 준비물 정리 문서. 금액 3,000원`;
    const result = { skill: "document-draft", text: "만들었습니다.", draft: { kind: "document", writeMode: "create", title: "실험 준비물 정리", content }, tokenUsage: null };
    const d = deps('{"fixes":0}');
    const now = new Date("2026-12-26T03:00:00Z");
    const out = await checkSkillDraft({ ...env(request), now }, result, d);
    expect(d.calls[0].messages[0].content).toContain("<wrong>");
    expect(out.draft.content).toContain("1월 4일(월)");
    expect(out.text).toContain("확인할 것:");
    const refined = await checkSkillDraft({ ...env(request), now }, { ...result, draft: { ...result.draft, writeMode: "refine" } }, deps('{"fixes":0}'));
    expect(refined.draft.content).toBe(content);
    expect(refined.text).toContain("요일이 달력과 다름");
  });

  test("부탁한 분량을 벗어난 문서는 센 값을 검토에 넘기고, 남으면 알린다", async () => {
    const content = `# 갑신정변\n\n${"가나다라마바사아자차".repeat(40)}`;
    const result = { skill: "document-draft", text: "만들었습니다.", draft: { kind: "document", writeMode: "create", title: "갑신정변", content }, tokenUsage: null };
    const d = deps('{"fixes":0}');
    const out = await checkSkillDraft(env("갑신정변 읽기 자료 300자쯤으로 써 줘"), result, d);
    expect(d.calls[0].messages[0].content).toContain("부탁한 분량은 300자인데 쓴 글은 400자입니다");
    expect(out.text).toContain("부탁한 분량은 300자인데");
  });

  test("화면이 준 자료는 검토의 근거로 넘긴다", () => {
    expect(screenEvidence({ sourceText: " 금액 186,000원 ", attachments: [{ text: "영수증 3장" }, { key: "x" }] })).toEqual(["금액 186,000원", "영수증 3장"]);
  });

  describe("칸으로 된 초안은 화면이 그리는 칸을 고친다", () => {
    const now = new Date("2026-12-27T01:00:00Z");
    const doc = {
      kicker: "가정통신문", title: "박물관 견학 안내", meta: ["2학년"],
      blocks: [
        { kind: "text", text: "즐거운 견학을 準備했습니다.\n함께해 주세요." },
        { kind: "facts", rows: [["신청 마감", "5월 7일(목)"], ["참가비", "9,000원"]] },
        { kind: "list", items: ["도시락을 챙겨 주세요.", "편한 신발을 신겨 주세요.", "신청서는 담임 선생님께 내 주세요.", "일교차가 크니 겉옷을 챙겨 주시고, 멀미가 있는 학생은 미리 알려 주세요."] },
      ],
    };
    const request = "박물관 견학 가정통신문. 신청 마감 5월 7일, 참가비 9,000원, 도시락";
    const reply = (from, to) => {
      const calls = [];
      return { calls, logAIUsage: () => {}, generateText: async (req) => { calls.push(req); return { text: req.messages[0].content.split("<text>\n")[1].replace("\n</text>", "").replace(from, to), tokenUsage: { totalTokens: 50 } }; } };
    };
    const result = (extra = {}) => ({ skill: "document-draft", text: "만들었습니다.", draft: { kind: "document", writeMode: "create", title: doc.title, content: "앞 글", look: "apricot", doc, ...extra }, tokenUsage: { totalTokens: 1000 } });

    test("스타일 문서: 섞인 한자와 틀린 요일을 칸에서 고치고 글도 같게 맞춘다", async () => {
      const d = reply("準備", "준비");
      const out = await checkSkillDraft({ ...env(request), now }, result(), d);
      expect(out.draft.doc.blocks[0].text).toBe("즐거운 견학을 준비했습니다.\n함께해 주세요.");
      expect(out.draft.doc.blocks[1].rows).toEqual([["신청 마감", "5월 7일(금)"], ["참가비", "9,000원"]]);
      expect(out.draft.content).toContain("- **신청 마감**: 5월 7일(금)");
      expect(out.draft.content).not.toContain("準備");
      expect(d.calls).toHaveLength(1); // 화면에 닿지 않는 글 검토는 부르지 않는다
      expect(out.tokenUsage.totalTokens).toBe(1050);
    });

    test("고칠 것이 없으면 모델을 부르지 않고, 다른 글자까지 바꾼 답은 받지 않는다", async () => {
      const clean = { ...doc, blocks: doc.blocks.slice(2) };
      const quiet = reply("", "");
      expect((await checkSkillDraft({ ...env(request), now }, result({ doc: clean }), quiet)).draft.doc).toEqual(clean);
      expect(quiet.calls).toHaveLength(0);
      const loose = await checkSkillDraft({ ...env(request), now }, result(), reply("즐거운 견학을 準備", "신나는 견학을 준비"));
      expect(loose.draft.doc.blocks[0].text).toBe(doc.blocks[0].text);
    });

    test("다듬기는 틀린 요일을 고치지 않고 알린다", async () => {
      const out = await checkSkillDraft({ ...env("모자를 더해 줘"), now }, result({ writeMode: "refine" }), reply("準備", "준비"));
      expect(out.draft.doc.blocks[1].rows[0][1]).toBe("5월 7일(목)");
      expect(out.text).toContain("요일이 달력과 다름");
    });

    test("요청이 요일과 함께 준 날짜는 그 요일을 지킨다", async () => {
      const site = { name: "축제", menu: [], blocks: [{ kind: "hero", title: "10월 15일 금요일 축제", kicker: "", text: "" }], foot: "" };
      const out = await checkSkillDraft({ ...env("10월 15일 금요일 축제 홈페이지"), now }, { skill: "site-draft", text: "만들었습니다.", draft: { kind: "site", title: "축제", look: "riso", site }, tokenUsage: null }, reply("", ""));
      expect(out.draft.site.blocks[0].title).toBe("10월 15일 금요일 축제");
    });

    test("홈페이지: 새 구역과 바꿀 글은 고치고, 찾을 글(from)은 그대로 둔다", async () => {
      const ops = [{ op: "text", n: 1, from: "5월 7일(목) 準備", to: "5월 7일(목)까지 準備물을 냅니다" }];
      const out = await checkSkillDraft({ ...env("날짜를 고쳐 줘"), now }, { skill: "site-draft", text: "고쳤습니다.", draft: { kind: "site", title: "", look: "", ops }, tokenUsage: null }, reply("準備", "준비"));
      expect(out.draft.ops).toEqual([{ op: "text", n: 1, from: "5월 7일(목) 準備", to: "5월 7일(금)까지 준비물을 냅니다" }]);
    });
  });
});
