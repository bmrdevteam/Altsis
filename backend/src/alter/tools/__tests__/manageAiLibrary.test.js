/**
 * 학교 공식 AI 라이브러리(#1159 P1-6): Alter 라이브러리 화면과 같은 컨트롤러로 저장하고, 카드에 바뀌는 것을 적는다.
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import tool from "../defs/manageAiLibrary.tool.js";

const manager = { _id: "u1", userId: "boss", academyId: "acad", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
const member = { ...manager, schools: [{ school: "s1", schoolAuth: "member" }] };

const setup = ({ user = manager, alterOn = true } = {}) => {
  const store = {
    school: [
      { _id: "i1", title: "수업 설계 지침", kind: "instruction", visibility: "school", skillTags: ["syllabus-draft"], content: "목표부터 적는다" },
      { _id: "i2", title: "학교 교육계획서", kind: "learning", visibility: "school", skillTags: [], content: "", fileKey: "k2" },
    ],
    shared: [{ _id: "i3", title: "과학 실험 안전 수칙", kind: "learning", visibility: "shared", skillTags: ["chat"], content: "보안경" }],
  };
  const calls = [];
  const school = { _id: "s1", schoolName: "햇살중", aiConfig: { skills: { "syllabus-draft": { libraryItemIds: ["i1"] } } } };
  const ctx = {
    user,
    academyId: "acad",
    school: { _id: "s1" },
    deps: {
      loadSchool: async () => school,
      academyAlterOn: async () => alterOn,
      loadLibraryItems: async (visibility) => JSON.parse(JSON.stringify(store[visibility] || [])),
      schoolControllers: {
        createAiLibraryItem: async (req, res) => {
          calls.push(["create", req.params, req.body]);
          const item = { _id: "new1", visibility: "school", ...req.body };
          store.school.push(item);
          return res.status(200).send({ item });
        },
        updateAiLibraryItem: async (req, res) => {
          calls.push(["update", req.params, req.body]);
          const from = [...store.school, ...store.shared].find((one) => one._id === req.params.itemId);
          Object.assign(from, req.body);
          if (req.body.visibility === "school") {
            store.shared = store.shared.filter((one) => one._id !== from._id);
            store.school.push(from);
          }
          return res.status(200).send({ item: from });
        },
        deleteAiLibraryItem: async (req, res) => {
          calls.push(["delete", req.params]);
          store.school = store.school.filter((one) => one._id !== req.params.itemId);
          return res.status(200).send({ success: true });
        },
      },
    },
  };
  return { ctx, calls, store };
};

const run = async (ctx, input) => {
  const card = await tool.propose(ctx, input);
  if (card.error || card.read) return { card };
  const done = await tool.commit(ctx, card.input, { pin: card.pin });
  const verified = await tool.verify(ctx, card.input, done);
  return { card, done, verified };
};

describe("manage_ai_library", () => {
  test("보기: 학교 공식과 교사 공유 항목을 종류·스킬과 함께 읽는다", async () => {
    const { ctx } = setup();
    const { card } = await run(ctx, { action: "list" });
    expect(card.read).toBe(true);
    expect(card.summary).toContain("학교 공식 2개: 「수업 설계 지침」(지침, 수업)");
    expect(card.summary).toContain("「학교 교육계획서」(학습정보, 모든 스킬(태그를 고르지 않으면 모든 스킬에 노출), 파일)");
    expect(card.summary).toContain("교사 공유(학교 공식으로 올릴 수 있음) 1개");
  });

  test("만들기: 화면과 같은 컨트롤러로 학교 공식 글 항목을 저장하고 고른 스킬에 연결된다고 적는다", async () => {
    const { ctx, calls } = setup();
    const { card, done, verified } = await run(ctx, { action: "create", title: "평가 문장 규칙", content: "학생 이름 대신 학생으로", kind: "instruction", skills: ["evaluation-draft"] });
    expect(card.summary).toBe("학교 공식 지침 「평가 문장 규칙」을 만들고, 저장하면 평가 스킬에 바로 연결됩니다(연결을 따로 부르지 않음).");
    expect(card.card.note).toContain("그 스킬에 바로 연결");
    expect(calls).toEqual([["create", { _id: "s1" }, { title: "평가 문장 규칙", content: "학생 이름 대신 학생으로", kind: "instruction", skillTags: ["evaluation-draft"] }]]);
    expect(done.refresh).toBe("library,school");
    expect(verified).toEqual({ ok: true });
  });

  test("같은 제목이 있으면 만들지 않고 고치기로 안내한다, 본문이 없으면 묻게 한다", async () => {
    const { ctx } = setup();
    expect((await tool.propose(ctx, { action: "create", title: "수업 설계 지침", content: "x" })).summary).toContain("action update");
    expect((await tool.propose(ctx, { action: "create", title: "새 지침" })).summary).toContain("물으세요");
  });

  test("고치기: 바뀌는 칸만 보내고, 스킬 태그 전후를 카드에 적는다", async () => {
    const { ctx, calls } = setup();
    const { card, verified } = await run(ctx, { action: "update", item: "수업 설계", skills: ["syllabus-draft", "chat"] });
    expect(card.summary).toBe("학교 공식 항목 「수업 설계 지침」의 스킬을 고칩니다.");
    expect(card.card.fields.find((one) => one.label === "스킬").value).toBe("수업 → 수업, 챗봇");
    expect(calls[0]).toEqual(["update", { _id: "s1", itemId: "i1" }, { skillTags: ["syllabus-draft", "chat"] }]);
    expect(verified).toEqual({ ok: true });
    expect((await tool.propose(ctx, { action: "update", item: "수업 설계 지침", kind: "instruction" })).read).toBe(true);
  });

  test("지우기: 연결된 스킬과 되살릴 수 없음을 카드에 적고, 저장 뒤 목록에서 빠졌는지 본다", async () => {
    const { ctx, calls } = setup();
    const { card, verified } = await run(ctx, { action: "delete", item: "수업 설계 지침" });
    expect(card.card.fields.find((one) => one.label === "연결된 스킬").value).toBe("수업");
    expect(card.card.note).toContain("되살릴 수 없습니다");
    expect(calls).toEqual([["delete", { _id: "s1", itemId: "i1" }]]);
    expect(verified).toEqual({ ok: true });
    const file = await tool.propose(ctx, { action: "delete", item: "교육계획서" });
    expectCardSaid(file, "manage_ai_library");
    expect(file.card.note).toContain("올린 파일도 함께 지워집니다");
  });

  test("올리기: 교사 공유 항목을 학교 공식으로, 이미 공식이면 읽기로 답한다", async () => {
    const { ctx, calls } = setup();
    const { card, verified } = await run(ctx, { action: "promote", item: "실험 안전" });
    expect(card.summary).toBe("교사 공유 항목 「과학 실험 안전 수칙」을 학교 공식 항목으로 올립니다.");
    expect(calls[0]).toEqual(["update", { _id: "s1", itemId: "i3" }, { visibility: "school" }]);
    expect(verified).toEqual({ ok: true });
    expect((await tool.propose(ctx, { action: "promote", item: "수업 설계 지침" })).read).toBe(true);
  });

  test("못 찾거나 여럿이면 후보를 적고, 관리자가 아니거나 학원 Alter가 꺼져 있으면 카드를 만들지 않는다", async () => {
    const { ctx } = setup();
    expect((await tool.propose(ctx, { action: "delete", item: "없는 자료" })).summary).toContain("학교 공식 항목: 「수업 설계 지침」, 「학교 교육계획서」");
    expect((await tool.propose(ctx, { action: "delete", item: "학교" })).summary).toBeTruthy();
    expect((await tool.propose(setup({ user: member }).ctx, { action: "list" })).summary).toContain("학교 관리자만");
    expect((await tool.propose(setup({ alterOn: false }).ctx, { action: "list" })).summary).toContain("Alter가 꺼져");
  });

  test("턴 앞 미리 읽기: 학교 공식 항목 목록을 싣는다(newtools r11 lib-delete-missing)", async () => {
    const note = await tool.preread(setup().ctx, "라이브러리에서 없는 지침 지워 줘");
    expect(note).toContain("「수업 설계 지침」");
    expect(note).not.toContain("[코드 대조]");
    // 따옴표로 부른 이름이 없으면 코드가 대조해 알린다(newtools r13: 모델이 견주지 않고 delete를 불렀다).
    const missing = await tool.preread(setup().ctx, "라이브러리에서 '없는 지침' 지워 줘");
    expect(missing).toContain("지금 항목에 없는 것: 「없는 지침」");
    const present = await tool.preread(setup().ctx, "라이브러리에서 '수업 설계' 지워 줘");
    expect(present).not.toContain("[코드 대조]");
    expect(await tool.preread(setup({ user: member }).ctx, "x")).toBe("");
  });

  test("카드를 만든 뒤 항목이 바뀌면 저장하지 않는다", async () => {
    const { ctx, store } = setup();
    const card = await tool.propose(ctx, { action: "update", item: "수업 설계 지침", content: "새 본문" });
    store.school[0].content = "누군가 고친 본문";
    await expect(tool.commit(ctx, card.input, { pin: card.pin })).rejects.toThrow("카드를 만든 뒤");
  });
});

test("「학교 맥락에 추가해 줘」는 라이브러리 지침이 아니라 기억 도구로 돌리고, 한 턴에 한 번만 돌린다(rg-school-context-add)", async () => {
  const { ctx } = setup();
  Object.assign(ctx, { userMessage: "학교 맥락에 추가해 줘: '채점은 절대평가로 한다.'", turnFacts: {} });
  const item = { action: "create", title: "채점 원칙", content: "채점은 절대평가로 한다." };
  expect(await tool.propose(ctx, item)).toMatchObject({ redo: true, redoWith: "remember" });
  expect((await tool.propose(ctx, item)).redo).toBeUndefined();
  const quoted = setup().ctx;
  Object.assign(quoted, { userMessage: "학교 공식 지침으로 '학교 맥락 안내'를 만들어 줘", turnFacts: {} });
  expect((await tool.propose(quoted, item)).redo).toBeUndefined();
});
