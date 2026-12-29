/** Alter가 자료를 찾아 읽는 도구. 메모리 Mongo와 가짜 S3로, 화면과 같은 범위만 닿는지 본다. */
jest.mock("../../../_s3/fileBucket.js", () => require("../../../../tests/helpers/driveWorld.js").mockBucket());
jest.mock("../../../_database/redis/index.js", () => require("../../../../tests/helpers/driveWorld.js").mockRedis());
jest.mock("../../../models/Academy.js", () => require("../../../../tests/helpers/driveWorld.js").mockAcademy());

import { driveWorld } from "../../../../tests/helpers/driveWorld.js";
import { textSettled } from "../../../services/drive/text.js";
import { getTool } from "../registry.js";

const world = driveWorld();
const tool = () => getTool("read_materials");
const ctxOf = (user, role = "teacher") => ({
  academyId: world.HOME,
  user,
  academy: { driveEnabled: true, boardEnabled: true },
  school: world.school,
  season: { _id: world.oid(), school: world.school._id },
  registration: { role },
});
const ask = (user, input) => tool().handler(ctxOf(user), input);
const names = ({ items }) => items.map(({ name }) => name);

describe("read_materials", () => {
  test("자료를 켠 학원의 대화와 시간 예약에만 나온다", () => {
    expect(tool().include({ mode: "chat", driveEnabled: true })).toBe(true);
    expect(tool().include({ mode: "schedule", driveEnabled: true })).toBe(true);
    expect(tool().include({ mode: "event", driveEnabled: true })).toBe(false);
    expect(tool().include({ mode: "chat" })).toBe(false);
  });

  test("내 자료와 읽을 수 있는 보드의 자료만 이름과 내용으로 찾는다", async () => {
    const { writer, other, outsider } = world.people;
    await world.upload(writer, "내 현장학습.md", { text: "과학관" });
    await world.upload(other, "남의 현장학습.md", { text: "과학관" });
    await world.upload(other, "안내.txt", { space: world.boardId, text: "현장학습 버스 두 대" });
    await textSettled();
    const found = await ask(writer, { query: "현장학습" });
    expect(names(found).sort()).toEqual(["내 현장학습.md", "안내.txt"]);
    const [onBoard] = found.items.filter(({ name }) => name === "안내.txt");
    expect(onBoard).toMatchObject({ place: "보드 「시험 보드」", kind: "파일", readable: true, found: expect.stringContaining("버스 두 대") });
    expect(await ask(outsider, { query: "현장학습" })).toMatchObject({ items: [], error: expect.stringContaining("찾지 못했습니다") });
  });

  test("그대로는 없으면 낱말마다 찾아 많이 맞은 것부터 보이고, 그래도 없으면 다시 찾지 말라고 한다", async () => {
    const { writer, other } = world.people;
    await world.upload(writer, "예산 회의.md", { text: "작년" });
    await world.upload(writer, "졸업여행 회계 예산.md", { text: "올해" });
    await world.upload(other, "졸업여행 남의 자료.md", { text: "비밀" });
    await textSettled();
    const near = await ask(writer, { query: "졸업여행 예산 총액표" });
    expect(names(near)).toEqual(["졸업여행 회계 예산.md", "예산 회의.md"]);
    expect(near.summary).toContain("그대로는 없고");
    expect((await ask(writer, { query: "수학여행 배치표" })).error).toContain("다시 찾지 말고");
  });

  test("id로 파일의 글과 여는 주소를 주고, 남의 자료는 없는 것과 같게 답한다", async () => {
    const { writer, other } = world.people;
    const file = await world.upload(writer, "회의록.md", { text: "# 회의\n다음 주 화요일" });
    const read = await ask(writer, { id: file.id });
    expect(read).toMatchObject({ text: "# 회의\n다음 주 화요일", file: { name: "회의록.md", place: "내 드라이브" }, links: [{ path: `/boards?item=${file.id}#materials` }] });
    const hidden = await ask(other, { id: file.id });
    expect(hidden).toEqual(await ask(other, { id: String(world.oid()) }));
    expect(hidden.error).toContain("없거나 볼 수 없습니다");
  });

  test("보드 이름을 주면 그 보드의 드라이브를 열고, 볼 수 없는 보드는 이름으로도 열리지 않는다", async () => {
    const { writer, other, outsider } = world.people;
    await world.upload(writer, "내 메모.md", { text: "메모" });
    await world.upload(other, "보드 안내.md", { space: world.boardId, text: "안내" });
    const opened = await ask(writer, { board: "시험 보드" });
    expect(names(opened)).toContain("보드 안내.md");
    expect(names(opened)).not.toContain("내 메모.md");
    expect(opened.summary).toContain("보드 「시험 보드」");
    await textSettled();
    expect(names(await ask(writer, { board: "시험", query: "메모" }))).toEqual([]);
    expect((await ask(writer, { board: "없는 이름" })).error).toContain("「시험 보드」");
    const hidden = await ask(outsider, { board: "시험 보드" });
    expect(hidden.items).toEqual([]);
    expect(hidden.error).not.toContain("볼 수 있는 보드: 「시험 보드」");
  });

  test("긴 글은 앞부분만 주고 그렇게 적는다", async () => {
    const file = await world.upload(world.people.writer, "긴 글.txt", { text: "가".repeat(13000) });
    const read = await ask(world.people.writer, { id: file.id });
    expect(read.text).toHaveLength(12000);
    expect(read).toMatchObject({ truncated: true, summary: expect.stringContaining("앞부분만") });
  });

  test("폴더 안과 맨 위를 보이고, 글이 없는 형식은 읽지 못한다고 답한다", async () => {
    const { writer } = world.people;
    const folder = await world.folder(writer, "수업");
    await world.upload(writer, "사진.png", { parent: folder.id });
    expect(names(await ask(writer, {}))).toEqual(["수업"]);
    const inside = await ask(writer, { id: folder.id });
    expect(inside.items).toEqual([expect.objectContaining({ name: "사진.png", place: "내 드라이브 › 수업", readable: false })]);
    expect((await ask(writer, { id: inside.items[0].id })).error).toContain("글로 읽을 수 없는");
  });

  test("학생은 쓰지 못한다", async () => {
    expect(await tool().handler(ctxOf(world.people.writer, "student"), {})).toMatchObject({ error: "권한이 없습니다." });
  });
});
