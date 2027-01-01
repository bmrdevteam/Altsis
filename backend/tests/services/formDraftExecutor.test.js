/**
 * 양식 초안 실행기(executeFormDraftSkill) 특성 시험(#873).
 * 권한, 새 양식·다듬기, 고쳐 쓰기 한 번(repair), ops 없을 때 다시 묻기를 고정한다.
 */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeFormDraftSkill } from "../../src/services/aiSkills.js";
import { logAIUsage } from "../../src/services/aiUsage.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const ADMIN = { _id: "u1", userId: "admin01", auth: "admin" };

const run = (context = {}, message = "동아리 활동 신청서 양식 만들어 줘", user = ADMIN) =>
  executeFormDraftSkill({ academyId: "test", user, academy: academy(), season: null, school: null, context, message });

const usage = (n) => ({ promptTokens: n, candidatesTokens: n, thoughtsTokens: 0, totalTokens: 2 * n });
const wrap = (obj) => `<<<JSON>>>\n${JSON.stringify(obj)}\n<<<END>>>`;
const label = (id, text) => ({ id, type: "paragraph", isHeader: true, data: { text } });
const tableBlock = (rows) => ({ id: "b2", type: "table", data: { columns: rows[0].map(() => 1), table: rows } });
const createReply = (inputCell = { id: "c2", type: "input", name: "동아리 이름", data: { text: "" } }) =>
  wrap({
    writeMode: "create",
    formType: "output",
    title: "동아리 신청서",
    blocks: [
      { id: "b1", type: "paragraph", data: { text: "신청할 동아리를 적어 주세요." } },
      tableBlock([[label("c1", "동아리 이름"), inputCell]]),
    ],
  });
const CURRENT = [{ id: "t1", type: "table", data: { columns: [1, 1], table: [[label("x1", "제목"), { id: "x2", type: "paragraph", data: { text: "옛 글" } }]] } }];

beforeEach(() => {
  fakeProvider.reset();
  logAIUsage.mockClear();
});

describe("① 정상", () => {
  test("새 양식 블록을 돌려준다", async () => {
    fakeProvider.reply(createReply());
    const out = await run();
    expect(out.skill).toBe("form-draft");
    expect(out.draft).toMatchObject({ kind: "form", writeMode: "create", title: "동아리 신청서" });
    expect(out.draft.blocks.map((b) => b.type)).toEqual(["paragraph", "table"]);
    expect(out.draft.ops).toBeUndefined();
    expect(out.text).toMatch(/^「동아리 신청서」 .+ 초안을 만들었습니다\./);
    expect(fakeProvider.calls).toHaveLength(1);
  });

  test("다듬기는 ops만 돌려주고 고친 곳을 센다", async () => {
    fakeProvider.reply(
      wrap({ writeMode: "refine", ops: [{ op: "updateCell", blockId: "t1", row: 0, col: 1, patch: { data: { text: "새 글" } } }] })
    );
    const out = await run({ writeMode: "refine", currentTitle: "옛 양식", currentBlocks: CURRENT }, "제목 칸 글을 바꿔 줘");
    expect(out.draft).toMatchObject({ kind: "form", writeMode: "refine", title: "옛 양식" });
    expect(out.draft.ops).toHaveLength(1);
    expect(out.draft.blocks).toBeUndefined();
    expect(out.text).toMatch(/^「옛 양식」 양식을 다듬었습니다\(/);
  });
});

describe("② 프롬프트 계약", () => {
  test("요청·출력 형식·현재 양식이 프롬프트에 들어간다", async () => {
    fakeProvider.reply(wrap({ writeMode: "refine", ops: [{ op: "updateCell", blockId: "t1", row: 0, col: 1, patch: { data: { text: "새 글" } } }] }));
    await run({ writeMode: "refine", currentBlocks: CURRENT }, "제목 칸 글을 바꿔 줘");
    const prompt = fakeProvider.userText(0);
    expect(prompt).toContain("## 교사 요청\n제목 칸 글을 바꿔 줘");
    expect(prompt).toContain('"writeMode": "refine"');
    expect(prompt).toContain("역할: 기존 양식에서 요청된 부분만 고칩니다.");
    expect(prompt).toContain('"t1"');
    expect(prompt).toContain("## 내부 데이터 연결 카탈로그");
  });
});

describe("③ 잘못된 입력·응답·오류", () => {
  test("관리자가 아니면 403, 쓸 정보가 없으면 400, 둘 다 모델을 부르지 않는다", async () => {
    await expect(run({}, "양식 만들어 줘", { ...ADMIN, auth: "teacher" })).rejects.toMatchObject({ status: 403 });
    // 계정 등급이 아니라 소속으로 정한 학교 관리자를 본다: 맡은 학교가 없는 매니저는 막고, 학교 관리자인 멤버는 연다.
    const at = (schoolAuth) => [{ school: "school1", schoolAuth }];
    await expect(run({}, "양식 만들어 줘", { ...ADMIN, auth: "manager", schools: at("member") })).rejects.toMatchObject({ status: 403 });
    await expect(run({}, "", { ...ADMIN, auth: "member", schools: at("manager") })).rejects.toMatchObject({ status: 400 });
    await expect(run({}, "")).rejects.toMatchObject({ status: 400 });
    expect(fakeProvider.calls).toHaveLength(0);
  });

  test("형식을 못 읽는 응답은 502", async () => {
    fakeProvider.reply("양식입니다");
    await expect(run()).rejects.toMatchObject({ status: 502, message: "양식 초안 형식을 해석하지 못했습니다. 다시 시도해 주세요." });
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: false }));
  });

  test("이름 없는 칸이 있으면 한 번 고쳐 쓰게 하고, 나아진 초안만 받는다", async () => {
    const unnamed = tableBlock([[{ id: "c9", type: "input", data: { text: "" } }]]);
    fakeProvider
      .reply(wrap({ writeMode: "create", title: "신청서", blocks: [unnamed] }))
      .reply(createReply());
    const out = await run();
    expect(fakeProvider.calls).toHaveLength(2);
    expect(fakeProvider.calls[1].messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(fakeProvider.calls[1].messages[2].content).toContain("만든 양식을 다시 보세요.");
    expect(out.draft.title).toBe("동아리 신청서");
  });

  test("다듬기에서 ops가 비면 한 번 다시 묻고, 그래도 없으면 502", async () => {
    fakeProvider.reply(wrap({ writeMode: "refine", ops: [] })).reply(wrap({ writeMode: "refine", ops: [] }));
    await expect(run({ writeMode: "refine", currentBlocks: CURRENT }, "고쳐 줘")).rejects.toMatchObject({
      status: 502,
      message: expect.stringContaining("고칠 블록을 찾지 못했습니다."),
    });
    expect(fakeProvider.calls).toHaveLength(2);
  });

  test("제공자 오류는 오류 코드를 붙여 그대로 던진다", async () => {
    fakeProvider.fail(Object.assign(new Error("boom"), { status: 401 }));
    await expect(run()).rejects.toMatchObject({ status: 401, code: "AI_INVALID_API_KEY" });
  });
});

describe("④ 사용량 합산", () => {
  test("고쳐 쓰기 호출까지 더해 성공 기록에 남긴다", async () => {
    const unnamed = tableBlock([[{ id: "c9", type: "input", data: { text: "" } }]]);
    fakeProvider.reply(wrap({ writeMode: "create", title: "신청서", blocks: [unnamed] }), usage(4)).reply(createReply(), usage(6));
    const out = await run();
    expect(out.tokenUsage).toEqual(usage(10));
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: true, tokenUsage: usage(10) }));
  });
});
