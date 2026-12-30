/** Alter가 드라이브를 정리하는 도구. 메모리 Mongo와 가짜 S3로, 카드에 적은 대로 저장되고 권한이 화면과 같은지 본다. */
jest.mock("../../../_s3/fileBucket.js", () => require("../../../../tests/helpers/driveWorld.js").mockBucket());
jest.mock("../../../_database/redis/index.js", () => require("../../../../tests/helpers/driveWorld.js").mockRedis());
jest.mock("../../../models/Academy.js", () => require("../../../../tests/helpers/driveWorld.js").mockAcademy());

import { driveWorld } from "../../../../tests/helpers/driveWorld.js";
import { getTool } from "../registry.js";
import { expectCardSaid } from "./helpers/cardSaid.js";

const world = driveWorld();
const tool = () => getTool("manage_drive");
const ctxOf = (user, more = {}) => ({
  academyId: world.HOME,
  user,
  academy: { driveEnabled: true, boardEnabled: true },
  school: world.school,
  season: { _id: world.oid(), school: world.school._id },
  ...more,
});
/** 카드를 만들고 누른다. 누를 때는 서버가 그러듯 입력을 다시 검사하고 학원 설정을 싣지 않는다. */
const press = async (user, card) => {
  const ctx = { academyId: world.HOME, user, school: world.school };
  const input = tool().input.parse(JSON.parse(JSON.stringify(card.input)));
  const done = await tool().commit(ctx, input, { pin: card.pin });
  return { done, verified: await tool().verify(ctx, input, done) };
};
const run = async (user, input, more) => {
  const card = await tool().propose(ctxOf(user, more), tool().input.parse(input));
  if (card.error || card.read) return { card };
  return { card, ...(await press(user, card)) };
};
const read = (user, input) => getTool("read_materials").handler(ctxOf(user, { registration: { role: "teacher" } }), input);

describe("manage_drive", () => {
  test("드라이브를 켠 학원의 대화에서 드라이브 일을 말할 때만 나온다", () => {
    const at = { mode: "chat", driveEnabled: true, boardWork: true, work: ["drive"] };
    expect(tool().include(at)).toBe(true);
    expect(tool().include({ ...at, work: ["board"] })).toBe(false);
    expect(tool().include({ ...at, driveEnabled: false })).toBe(false);
    expect(tool().include({ ...at, mode: "schedule" })).toBe(false);
  });

  test("말한 본문을 없는 폴더까지 만들어 저장하고, 카드에 자리와 본문을 적는다", async () => {
    const { writer } = world.people;
    const { card, done, verified } = await run(writer, { action: "save", name: "급식 당번 메모.md", content: "이번 주 급식 당번은 2모둠입니다.", folder: "3월" });
    expectCardSaid(card, "manage_drive");
    expect(card.card.fields.map(({ value }) => value)).toEqual(["급식 당번 메모.md", "내 드라이브 › 3월", "이번 주 급식 당번은 2모둠입니다."]);
    expect(card.card.note).toBe("「3월」 폴더가 없어 함께 만듭니다.");
    expect([done.summary, done.refresh, verified]).toEqual(["「급식 당번 메모.md」를 드라이브에 저장했습니다.", "drive", { ok: true }]);
    const again = await run(writer, { action: "save", name: "급식 당번 메모.md", content: "둘째", folder: "3월" });
    expect(again.card.card.note).toBe("같은 이름의 파일이 있어 새 파일 이름 뒤에 번호가 붙습니다.");
    expect(again.done.expect.name).toBe("급식 당번 메모 (2).md");
    const saved = await read(writer, { id: done.expect.id });
    expect([saved.text, saved.file.place]).toEqual(["이번 주 급식 당번은 2모둠입니다.", "내 드라이브 › 3월"]);
  });

  test("content를 비우면 이 대화에서 만든 문서를 저장하고, 문서 형식으로 부탁하면 .md로 바꿔 알린다", async () => {
    const { writer } = world.people;
    const priorDoc = { title: "현장학습 안내", content: "# 안내\n10월 14일" };
    const { card, done } = await run(writer, { action: "save", name: "안내.docx" }, { priorDoc });
    expect(done.expect.name).toBe("안내.md");
    expect(card.followUp).toContain(".docx 대신 .md");
    expect((await read(writer, { id: done.expect.id })).text).toBe(priorDoc.content);
    expect((await run(writer, { action: "save" }, { priorDoc })).done.expect.name).toBe("현장학습 안내.md");
    expect((await run(writer, { action: "save", name: "빈 글" })).card.summary).toContain("저장할 글이 없습니다");
  });

  test("폴더를 만들고, 파일을 이름으로 찾아 이름을 바꾸고 옮기고 버린다", async () => {
    const { writer } = world.people;
    const file = await world.upload(writer, "회의록.txt", { text: "안건" });
    const made = await run(writer, { action: "folder", name: "2학기" });
    expect(made.verified).toEqual({ ok: true });
    expect((await run(writer, { action: "folder", name: "2학기" })).card.read).toBe(true);
    const renamed = await run(writer, { action: "rename", item: "회의록", name: "9월 회의록" });
    expect([renamed.card.input.item, renamed.done.expect.name, renamed.verified]).toEqual([file.id, "9월 회의록.txt", { ok: true }]);
    const moved = await run(writer, { action: "move", item: "9월 회의록", folder: "2학기/9월" });
    expect([moved.card.card.fields.at(-1).value, moved.verified]).toEqual(["내 드라이브 › 2학기 › 9월", { ok: true }]);
    expect((await run(writer, { action: "move", item: "2학기", folder: "2학기/9월" })).card.summary).toContain("자기 안으로");
    const trashed = await run(writer, { action: "trash", item: "2학기" });
    expect(trashed.card.card).toMatchObject({ danger: true, note: "폴더 안에 든 것도 함께 휴지통으로 갑니다. 30일 안에는 드라이브의 휴지통에서 되돌릴 수 있습니다." });
    expect(trashed.verified).toEqual({ ok: true });
  });

  test("폴더를 만들고 거기로 옮기라는 말은 옮기기 카드들로 한 번에 한다(폴더는 한 번만 생긴다)", async () => {
    const { writer } = world.people;
    for (const name of ["준비물 안내.md", "대출 규정.md"]) await world.upload(writer, name, { text: "본문" });
    const more = { turnFacts: {}, userMessage: "내 드라이브에 「새 묶음」 폴더를 만들고 준비물 안내, 대출 규정 두 파일을 그 폴더로 옮겨 줘" };
    const asked = await run(writer, { action: "folder", name: "새 묶음" }, more);
    expect(asked.card).toMatchObject({ redo: true, error: "INVALID_INPUT" });
    expect(asked.card.summary).toContain("「준비물 안내.md」");
    expect(asked.card.summary).toContain("folder 「새 묶음」");
    const cards = [];
    for (const item of ["준비물 안내", "대출 규정"]) cards.push(await tool().propose(ctxOf(writer, more), tool().input.parse({ action: "move", item, folder: "새 묶음" })));
    const [one, two] = [await press(writer, cards[0]), await press(writer, cards[1])];
    expect([one.verified, two.verified]).toEqual([{ ok: true }, { ok: true }]);
    expect(two.done.expect.parent).toBe(one.done.expect.parent);
    // 폴더만 만들라는 말은 그대로 되고, 파일 이름이 섞인 말도 두 번째 부름은 막지 않는다.
    expect((await run(writer, { action: "folder", name: "빈 폴더" }, { turnFacts: {}, userMessage: "「빈 폴더」 폴더 만들어 줘" })).verified).toEqual({ ok: true });
    expect((await run(writer, { action: "folder", name: "또 폴더" }, more)).verified).toEqual({ ok: true });
  });

  test("보드 드라이브: 쓸 수 있는 사람만 저장하고, 남의 파일은 바꾸지 못하며, 남의 내 드라이브는 없는 것과 같다", async () => {
    const { writer, other, reader } = world.people;
    const board = "시험 보드";
    const { card, verified } = await run(writer, { action: "save", name: "안내", content: "본문", board });
    expect(card.card.note).toBe("「시험 보드」 보드를 볼 수 있는 사람은 누구나 이 드라이브를 봅니다.");
    expect(verified).toEqual({ ok: true });
    expect((await run(reader, { action: "save", name: "안내", content: "본문", board })).card.error).toBeTruthy();
    expect((await run(other, { action: "trash", item: "안내.md", board })).card.summary).toContain("권한이 없습니다");
    const mine = await world.upload(writer, "내 것.txt", { text: "비밀" });
    expect((await run(other, { action: "trash", item: mine.id })).card.error).toBeTruthy();
    expect((await run(other, { action: "rename", item: "내 것", name: "바꿈" })).card.summary).toContain("없습니다");
    // 보드의 내 파일을 내 드라이브로
    const home = await run(writer, { action: "move", item: "안내.md", board: "me", folder: "" });
    expect(home.card.card.note).toContain("원본은 휴지통으로");
    expect(home.verified).toEqual({ ok: true });
  });

  test("카드를 만든 뒤 이름이 바뀌었거나 권한이 없는 사람이 누르면 멈춘다", async () => {
    const { writer, other } = world.people;
    const file = await world.upload(writer, "원고.txt", { text: "글" });
    const card = await tool().propose(ctxOf(writer), { action: "trash", item: "원고" });
    await expect(press(other, card)).rejects.toMatchObject({ status: 404 });
    await run(writer, { action: "rename", item: file.id, name: "새 원고" });
    await expect(press(writer, card)).rejects.toMatchObject({ code: "CHANGED_SINCE_CARD" });
  });

  test("같은 이름이 여럿이면 자리와 함께 물을 말을 준다", async () => {
    const { writer } = world.people;
    await world.upload(writer, "계획.txt", { text: "1" });
    await run(writer, { action: "save", name: "계획.txt", content: "2", folder: "보관" });
    expect((await run(writer, { action: "trash", item: "계획" })).card.summary).toContain("2개입니다");
  });
});
