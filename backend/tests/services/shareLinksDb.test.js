/**
 * 외부 공유 링크(services/share): 누가 켜는지, 로그인 없이 무엇이 언제까지 보이는지. 메모리 Mongo와 진짜 드라이브 라우터로 본다.
 */
jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());

import * as shares from "../../src/controllers/shares.js";
import { ShareLink } from "../../src/models/ShareLink.js";
import { decideParentApi } from "../../src/services/parentAccess.js";
import { readSource } from "../../src/services/postSource.js";
import { academy, driveWorld } from "../helpers/driveWorld.js";
import { call } from "../helpers/packWorld.js";

const world = driveWorld();
const { HOME, models } = world;
const DAY = 24 * 60 * 60 * 1000;
const dayAfter = (days) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

const manage = (handler, user, kind, id, body = {}) => call(handler, user, { params: { kind, id: String(id) }, body });
const paramsOf = (link) => {
  const [academyId, secret] = link.path.split("/");
  return { academyId, secret };
};
const visit = (link, handler = shares.view, more = {}) => call(handler, undefined, { params: { ...paramsOf(link), ...more } });

let teacher;
const teaches = (user) => models.Registration(HOME).collection.insertOne({ user: user._id, school: world.school._id, schoolId: "samplehs", role: "teacher", isActivated: true });

const makePost = async (fields = {}) => {
  const { insertedId } = await models.Post(HOME).collection.insertOne({
    board: world.board._id,
    author: teacher._id,
    authorName: "글쓴이이름",
    title: "입학 설명회",
    content: "1월 24일 강당",
    isActive: true,
    isDraft: false,
    surveys: [{ title: "비밀 설문" }],
    attachments: [
      { type: "file", fileName: "안내.pdf", fileSize: 9, key: `${HOME}/posts/guide.pdf` },
      { type: "link", url: "https://example.com/", ogTitle: "오시는 길" },
      { type: "link", url: "javascript:alert(1)" },
    ],
    ...fields,
  });
  return insertedId;
};
const openPost = async (body, fields) => {
  const id = await makePost(fields);
  const answer = await manage(shares.save, teacher, "post", id, body);
  return { id, link: answer.body.link, status: answer.status };
};

beforeEach(async () => {
  await Promise.all([ShareLink(HOME).deleteMany({}), models.Post(HOME).deleteMany({}), models.User(HOME).deleteMany({})]);
  await ShareLink(HOME).init();
  await models.School(HOME).updateOne({ _id: world.school._id }, { shareEnabled: true });
  teacher = world.people.manager;
});

describe("보드 문서", () => {
  test("켠 링크는 로그인 없이 학교 이름, 제목, 내용, 첨부만 보인다", async () => {
    const { link, status } = await openPost();
    expect(status).toBe(200);
    expect(link).toMatchObject({ path: expect.stringMatching(new RegExp(`^${HOME}/[a-f0-9]{64}$`)), download: true });
    const { body } = await visit(link);
    expect(body).toEqual({
      school: { name: "시험학교", logo: null },
      title: "입학 설명회",
      mode: "document",
      download: true,
      content: "1월 24일 강당",
      attachments: [
        { index: 0, name: "안내.pdf", size: 9 },
        { index: 1, name: "오시는 길", url: "https://example.com/" },
      ],
    });
    expect(JSON.stringify(body)).not.toMatch(/글쓴이이름|비밀 설문|posts\//);
    expect((await visit(link, shares.fileUrl, { index: "0" })).body.url).toContain("download");
    expect((await visit(link, shares.fileUrl, { index: "1" })).status).toBe(404);
  });

  test("다운로드를 끄면 첨부 파일은 보이지도, 받지도 못하고 주소는 그대로다", async () => {
    const { id, link } = await openPost();
    const changed = (await manage(shares.save, teacher, "post", id, { download: false })).body.link;
    expect(changed).toEqual({ ...link, download: false });
    expect((await visit(link)).body.attachments).toEqual([{ index: 1, name: "오시는 길", url: "https://example.com/" }]);
    expect((await visit(link, shares.fileUrl, { index: "0" })).status).toBe(404);
  });

  test("시트로 만든 문서는 원본 파일을 받아 그린다", async () => {
    const file = { type: "file", fileName: "표.xlsx", fileSize: 3, key: `${HOME}/posts/table.xlsx` };
    const { docSource } = readSource(HOME, { docSource: { mode: "sheet", key: file.key }, attachments: [file], content: "표" });
    const { link } = await openPost({}, { content: "표", attachments: [file], docSource });
    expect((await visit(link)).body).toMatchObject({ mode: "sheet", size: 3, attachments: [] });
    expect((await visit(link, shares.fileUrl)).status).toBe(200);
  });

  test.each([
    ["비공개 글", { isDraft: true }, "SHARE_ONLY_PUBLIC_DOC"],
    ["기록을 불러오는 글", { content: "{{#sheet 상담}}\n{{이름}}" }, "SHARE_HAS_RECORDS"],
  ])("%s은 켤 수 없고, 켠 뒤에 그렇게 되어도 열리지 않는다", async (_name, fields, code) => {
    expect(await manage(shares.save, teacher, "post", await makePost(fields))).toMatchObject({ status: 409, body: { code } });
    const { id, link } = await openPost();
    await models.Post(HOME).updateOne({ _id: id }, fields);
    expect((await visit(link)).status).toBe(404);
  });

  test("글이나 보드를 지우거나, 학교가 끄거나, 학원이 꺼지면 닫히고, 다시 켜면 같은 주소로 열린다", async () => {
    const { id, link } = await openPost();
    const closes = async (change, undo) => {
      await change();
      expect((await visit(link)).status).toBe(404);
      await undo();
      expect((await visit(link)).status).toBe(200);
    };
    const set = (model, _id, field) => (value) => models[model](HOME).updateOne({ _id }, { [field]: value });
    const [post, board, share] = [set("Post", id, "isActive"), set("Board", world.board._id, "isActive"), set("School", world.school._id, "shareEnabled")];
    await closes(() => post(false), () => post(true));
    await closes(() => board(false), () => board(true));
    await closes(() => share(false), () => share(true));
    await closes(() => void (academy.doc.isActivated = false), () => void (academy.doc.isActivated = true));
  });
});

describe("기한", () => {
  test("고르지 않으면 30일이고, 바꾸거나 없앨 수 있다", async () => {
    const { id, link } = await openPost();
    const left = (new Date(`${link.until}T00:00:00Z`).getTime() - Date.now()) / DAY;
    expect(left).toBeGreaterThan(28);
    expect(left).toBeLessThan(31);
    expect((await manage(shares.save, teacher, "post", id, { until: dayAfter(7) })).body.link.until).toBe(dayAfter(7));
    expect((await manage(shares.save, teacher, "post", id, { until: null })).body.link.until).toBeNull();
    expect((await manage(shares.find, teacher, "post", id)).body.link).toEqual({ ...link, until: null });
  });

  test("지난 날과 날이 아닌 글은 받지 않고, 기한이 지난 링크는 열리지 않는다", async () => {
    const { id, link } = await openPost();
    for (const until of ["2020-01-01", "내일", ""]) {
      expect((await manage(shares.save, teacher, "post", id, { until })).body.code).toBe("SHARE_BAD_UNTIL");
    }
    await ShareLink(HOME).updateOne({ target: id }, { expiresAt: new Date(Date.now() - 1000) });
    expect((await visit(link)).status).toBe(404);
  });
});

test("끄면 주소가 닫히고, 다시 켜면 새 주소다", async () => {
  const { id, link } = await openPost();
  expect((await manage(shares.remove, teacher, "post", id)).body.link).toBeNull();
  expect((await visit(link)).status).toBe(404);
  expect((await manage(shares.save, teacher, "post", id)).body.link.path).not.toBe(link.path);
});

test("학교가 허락하지 않았거나, 고칠 수 없는 사람은 켤 수 없다", async () => {
  const id = await makePost();
  for (const name of ["writer", "reader", "outsider", "parent"]) {
    expect((await manage(shares.save, world.people[name], "post", id)).status).toBe(403);
  }
  await models.School(HOME).updateOne({ _id: world.school._id }, { $unset: { shareEnabled: 1 } });
  expect(await manage(shares.save, teacher, "post", id)).toMatchObject({ status: 403, body: { code: "SHARE_OFF_AT_SCHOOL" } });
  expect(await ShareLink(HOME).countDocuments({})).toBe(0);
});

test("학생은 자기가 쓴 글도 켤 수 없다", async () => {
  const { writer } = world.people;
  const id = await makePost({ author: writer._id });
  expect((await manage(shares.save, writer, "post", id)).status).toBe(403);
});

describe("드라이브 파일", () => {
  const board = () => ({ space: world.boardId });

  test("보드의 파일: 업로드한 사람이 교사가 아니면 켤 수 없고, 학교 관리자는 켠다", async () => {
    const file = await world.upload(world.people.writer, "소개.pptx", board());
    expect((await manage(shares.save, world.people.writer, "file", file.id)).status).toBe(403);
    const { body, status } = await manage(shares.save, world.people.manager, "file", file.id);
    expect(status).toBe(200);
    const shown = (await visit(body.link)).body;
    expect(shown).toMatchObject({ title: "소개.pptx", mode: "slides", school: { name: "시험학교" }, attachments: [] });
    expect(JSON.stringify(shown)).not.toMatch(/시험 writer|drive\//);
    expect((await visit(body.link, shares.fileUrl)).body.url).toContain("download");
  });

  test("내 드라이브의 파일은 그 학교의 교사가 켜고, 남의 것은 켤 수 없다", async () => {
    const { writer, manager } = world.people;
    const school = String(world.school._id);
    const file = await world.upload(writer, "안내.pdf");
    expect((await manage(shares.save, writer, "file", file.id, { school })).status).toBe(403);
    await teaches(writer);
    expect((await manage(shares.save, writer, "file", file.id)).status).toBe(400);
    expect((await manage(shares.save, writer, "file", file.id, { school: String(world.oid()) })).status).toBe(403);
    expect((await manage(shares.save, manager, "file", file.id, { school })).status).toBe(404);
    const { body } = await manage(shares.save, writer, "file", file.id, { school });
    // 주인의 계정이 없거나 꺼지면 닫힌다
    expect((await visit(body.link)).status).toBe(404);
    await models.User(HOME).collection.insertOne({ _id: writer._id, userId: "writer", isActive: true });
    expect((await visit(body.link)).body).toMatchObject({ mode: "pdf", viewUrl: "https://files.test/view" });
    expect((await visit(body.link, shares.body)).status).toBe(404);
  });

  test("휴지통에 넣거나, 위 폴더를 버리거나, 드라이브를 끄면 닫힌다", async () => {
    const { manager } = world.people;
    const folder = await world.folder(manager, "폴더", board());
    const file = await world.upload(manager, "글.txt", { ...board(), parent: folder.id });
    const { link } = (await manage(shares.save, manager, "file", file.id)).body;
    const as = world.as(manager);
    for (const id of [file.id, folder.id]) {
      await as("POST", "/items/trash", { ids: [id] });
      expect((await visit(link)).status).toBe(404);
      await as("POST", "/items/restore", { ids: [id] });
      expect((await visit(link)).status).toBe(200);
    }
    academy.doc.driveEnabled = false;
    expect((await visit(link)).status).toBe(404);
  });

  test("폴더는 켤 수 없고, 화면에서 볼 수 없는 파일은 다운로드를 끌 수 없다", async () => {
    const { manager } = world.people;
    const folder = await world.folder(manager, "폴더", board());
    expect((await manage(shares.save, manager, "file", folder.id)).status).toBe(403);
    const zip = await world.upload(manager, "묶음.zip", board());
    expect((await manage(shares.find, manager, "file", zip.id)).body).toEqual({ link: null, needsDownload: true });
    expect((await manage(shares.save, manager, "file", zip.id, { download: false })).body.code).toBe("SHARE_NEEDS_DOWNLOAD");
    const { link } = (await manage(shares.save, manager, "file", zip.id)).body;
    expect((await visit(link)).body.mode).toBeNull();
  });
});

test("모르는 종류, 잘못된 번호, 없는 주소는 404다", async () => {
  expect((await manage(shares.find, teacher, "constructor", world.oid())).status).toBe(404);
  expect((await manage(shares.find, teacher, "post", "아무거나")).status).toBe(404);
  expect((await visit({ path: `${HOME}/${"0".repeat(64)}` })).status).toBe(404);
  expect((await visit({ path: "root/x" })).status).toBe(404);
});

test("학부모 계정도 받은 링크는 열지만, 켜고 끄는 길은 막혀 있다", () => {
  const ask = (method, path) => decideParentApi({ method, path, userId: "p" }).ok;
  expect(ask("GET", `/shares/open/${HOME}/${"0".repeat(64)}`)).toBe(true);
  expect(ask("GET", "/shares/post/1")).toBe(false);
  expect(ask("PUT", "/shares/post/1")).toBe(false);
});
