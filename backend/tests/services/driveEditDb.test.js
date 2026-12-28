/** 자료의 내용이 바뀌는 일: 저장, 충돌, 버전 기록, 복원, 내용 찾기, 작은 그림. 메모리 Mongo와 가짜 S3로 본다. */
jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());

import { academy, driveWorld, s3 } from "../helpers/driveWorld.js";
import { cleanAcademy } from "../../src/services/drive/cleanup.js";
import { DRIVE_LIMITS } from "../../src/services/drive/limits.js";
import { textSettled } from "../../src/services/drive/text.js";
import { exportMarkdown } from "../../src/services/markdownExport/index.js";
import { buildZip } from "../../src/services/markdownExport/zip.js";

const world = driveWorld();
const me = () => world.people.writer;
const call = (...args) => world.as(me())(...args);
const items = () => world.models.DriveItem(world.HOME);
const versions = () => world.models.DriveVersion(world.HOME);
const usedByAcademy = () => academy.doc.plans.shift.usedBytes;
const history = async (id) => (await call("GET", `/items/${id}/versions`)).body.versions;
const content = async (id, version) => (await call("GET", `/items/${id}/content${version ? `?version=${version}` : ""}`)).text;
/** 그 파일의 저장을 모두 minutes분 전 일로 만든다. */
const age = (id, minutes) => versions().collection.updateMany({ itemId: world.models.DriveItem(world.HOME).hydrate({ _id: id })._id }, { $set: { since: new Date(Date.now() - minutes * 60000) } });

describe("저장", () => {
  test("새 버전이 되고, 내용은 저장한 그대로 나온다. 브라우저가 문서로 열지 못하게 답한다", async () => {
    const file = await world.upload(me(), "a.html", { text: "처음" });
    const { body } = await world.save(me(), file.id, "<script>1</script>", { lost: "chart:2,memo:1" });
    expect(body.item.version).not.toBe(file.version);
    const answer = await call("GET", `/items/${file.id}/content`);
    expect(answer.text).toBe("<script>1</script>");
    expect(answer.headers.get("content-type")).toBe("application/octet-stream");
    expect(answer.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await content(file.id, file.version)).toBe("처음");
    expect(await history(file.id)).toEqual([
      expect.objectContaining({ current: true, how: "edit", original: false, byName: "시험 writer", lost: ["chart:2", "memo:1"] }),
      expect.objectContaining({ current: false, how: "upload", original: true, lost: [] }),
    ]);
  });

  test("빈 파일도 열리고 저장된다", async () => {
    const file = await world.upload(me(), "a.md", { text: "" });
    expect(await content(file.id)).toBe("");
    expect((await world.save(me(), file.id, "글")).status).toBe(200);
  });

  test("연 뒤에 바뀌었으면 409이고, 먼저 저장한 내용이 남는다", async () => {
    const file = await world.upload(me(), "a.txt");
    await world.save(me(), file.id, "먼저", { base: file.version });
    const late = await world.save(me(), file.id, "나중", { base: file.version });
    expect([late.status, late.body.message]).toEqual([409, "DRIVE_CHANGED"]);
    expect(await content(file.id)).toBe("먼저");
  });

  test("동시에 저장하면 하나만 되고, 진 쪽의 파일과 용량은 남지 않는다", async () => {
    const file = await world.upload(me(), "a.txt", { text: "1" });
    const send = (text) => world.save(me(), file.id, text, { base: file.version });
    const answers = await Promise.all(["aa", "bb", "cc", "dd"].map(send));
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409]);
    expect([s3.files.size, await versions().countDocuments(), usedByAcademy()]).toEqual([2, 2, 3]);
  });

  test("무엇 위에 저장하는지 없거나, 편집기가 없는 형식이거나, 너무 크면 받지 않는다", async () => {
    const file = await world.upload(me(), "a.txt");
    const pdf = await world.upload(me(), "a.pdf");
    const reason = async (...args) => (await world.save(me(), ...args)).body.message;
    expect((await call("PUT", `/items/${file.id}/content`, "글")).status).toBe(400);
    expect(await reason(pdf.id, "글")).toBe("DRIVE_NOT_EDITABLE");
    expect(await reason(file.id, "x".repeat(DRIVE_LIMITS.editBytes + 1))).toBe("DRIVE_EDIT_TOO_BIG");
    expect(await reason(file.id, "글", { lost: "<b>:1" })).toBe("LOST_INVALID");
  });

  test("S3에 쓰지 못하면 앞 내용이 그대로다", async () => {
    const file = await world.upload(me(), "a.txt", { text: "그대로" });
    s3.fail = "upload";
    expect((await world.save(me(), file.id, "새것")).status).toBe(500);
    s3.fail = null;
    expect(await content(file.id)).toBe("그대로");
    expect(await versions().countDocuments()).toBe(1);
  });

  test("한도를 넘으면 저장을 막는다", async () => {
    const file = await world.upload(me(), "a.txt", { text: "12345" });
    await world.models.School(world.HOME).updateOne({}, { $set: { driveLimits: { teacher: 8, student: 8 } } });
    expect((await world.save(me(), file.id, "12345")).body.message).toBe("DRIVE_USER_LIMIT");
    expect(await content(file.id)).toBe("12345");
  });
});

describe("버전 기록", () => {
  test("같은 사람이 10분 안에 다시 저장하면 하나로 모이고, 원본은 남으며, 빠진 것은 합쳐 적는다", async () => {
    const file = await world.upload(me(), "a.txt", { text: "1" });
    await world.save(me(), file.id, "22", { lost: "chart:1" });
    await world.save(me(), file.id, "333", { lost: "memo:1" });
    const rows = await history(file.id);
    expect(rows.map(({ size, lost }) => [size, lost])).toEqual([[3, ["chart:1", "memo:1"]], [1, []]]);
    expect([s3.files.size, usedByAcademy()]).toEqual([2, 4]);
  });

  test("먼저 저장된 것을 덮는 저장은 같은 사람의 것이어도 그 버전을 기록에 남긴다", async () => {
    const file = await world.upload(me(), "a.txt", { text: "처음" });
    const first = await world.save(me(), file.id, "컴퓨터에서");
    await world.save(me(), file.id, "휴대폰에서", { over: true });
    expect(await history(file.id)).toHaveLength(3);
    expect(await content(file.id, first.body.item.version)).toBe("컴퓨터에서");
  });

  test("10분은 이어서 고치기 시작한 때부터 센다. 쉬지 않고 저장해도 10분마다 하나씩 남는다", async () => {
    const file = await world.upload(me(), "a.txt");
    await world.save(me(), file.id, "하나");
    await age(file.id, 9);
    await world.save(me(), file.id, "둘");
    expect(await history(file.id)).toHaveLength(2);
    await age(file.id, 11);
    await world.save(me(), file.id, "셋");
    expect(await history(file.id)).toHaveLength(3);
  });

  test("다른 사람의 저장과 업로드한 버전은 모으지 않는다", async () => {
    const { writer, admin } = world.people;
    const file = await world.upload(writer, "a.txt", { space: world.boardId });
    await world.save(writer, file.id, "하나");
    await world.save(admin, file.id, "둘");
    await call("POST", `/items/${file.id}/versions?name=a.txt`, "셋");
    await world.save(writer, file.id, "넷");
    expect((await history(file.id)).map(({ byName, how }) => `${byName} ${how}`)).toEqual([
      "시험 writer edit",
      "시험 writer upload",
      "시험 admin edit",
      "시험 writer edit",
      "시험 writer upload",
    ]);
  });

  test("원본과 최근 30개만 남고, 지운 만큼 용량이 준다", async () => {
    const file = await world.upload(me(), "a.txt", { text: "원본" });
    for (let n = 0; n < DRIVE_LIMITS.versions + 3; n += 1) await call("POST", `/items/${file.id}/versions?name=a.txt`, "x");
    const rows = await history(file.id);
    expect(rows).toHaveLength(DRIVE_LIMITS.versions + 1);
    expect(rows[rows.length - 1].original).toBe(true);
    expect([s3.files.size, usedByAcademy()]).toEqual([rows.length, Buffer.byteLength("원본") + DRIVE_LIMITS.versions]);
  });

  test("기록에서 뺀 파일을 지우지 못하면 기록에는 안 보이고, 하루 정리가 치운다", async () => {
    const file = await world.upload(me(), "a.txt", { text: "1" });
    await world.save(me(), file.id, "22");
    s3.fail = "delete";
    expect((await world.save(me(), file.id, "333")).status).toBe(200);
    s3.fail = null;
    expect(await history(file.id)).toHaveLength(2);
    expect(await versions().countDocuments()).toBe(3);
    await cleanAcademy(world.HOME, new Date(Date.now() + 2 * DRIVE_LIMITS.pendingMs));
    expect([await versions().countDocuments(), s3.files.size, usedByAcademy()]).toEqual([2, 2, 4]);
    expect(await content(file.id)).toBe("333");
  });

  test("복원은 옛 내용으로 새 버전을 만든다. 그 버전은 다음 저장에 모이지 않고, 원본을 지워도 열린다", async () => {
    const file = await world.upload(me(), "a.txt", { text: "처음" });
    await world.save(me(), file.id, "나중");
    const restored = await call("POST", `/items/${file.id}/versions/${file.version}/restore`);
    expect(restored.status).toBe(200);
    expect(await content(file.id)).toBe("처음");
    await world.save(me(), file.id, "다시");
    const rows = await history(file.id);
    expect(rows.map(({ how }) => how)).toEqual(["edit", "restore", "edit", "upload"]);
    expect(rows[1].restoredFrom).toBe(rows[3].savedAt);
    expect((await call("POST", `/items/${file.id}/versions/${rows[0].id}/restore`)).status).toBe(409);
  });

  test("다른 파일의 버전은 그 파일에서 열리거나 복원되지 않는다", async () => {
    const [a, b] = [await world.upload(me(), "a.txt"), await world.upload(me(), "b.txt")];
    expect((await call("GET", `/items/${a.id}/content?version=${b.version}`)).status).toBe(404);
    expect((await call("POST", `/items/${a.id}/versions/${b.version}/restore`)).status).toBe(404);
  });
});

describe("내용으로 찾기", () => {
  const search = async (q) => {
    await textSettled();
    return (await call("GET", `/search?space=me&q=${encodeURIComponent(q)}`)).body.items;
  };

  test("이름에 없어도 내용에 있으면 찾고, 둘레의 글을 보인다. 새로 저장하면 새 내용으로 찾는다", async () => {
    const file = await world.upload(me(), "보고서.md", { text: `# 탐구\n\n![그림](data:image/png;base64,${"안전".repeat(3)})\n\n실험 전에 안전   수칙을 읽습니다 1\\. 장갑<p></p>` });
    await world.upload(me(), "안전 점검표.txt", { text: "표" });
    const found = await search("안전 수칙");
    expect(found.map(({ name, snippet }) => [name, snippet])).toEqual([["보고서.md", expect.stringMatching(/실험 전에 안전 수칙을 읽습니다 1\. 장갑$/)]]);
    expect((await search("안전")).map(({ name, snippet }) => [name, Boolean(snippet)]).sort()).toEqual([["보고서.md", true], ["안전 점검표.txt", false]]);
    await world.save(me(), file.id, "바뀐 글");
    expect(await search("안전 수칙")).toEqual([]);
    expect(await search("바뀐")).toHaveLength(1);
  });

  test("HTML은 태그와 스크립트를 빼고 찾는다. 사본도 찾는다", async () => {
    const file = await world.upload(me(), "a.html", { text: "<head><title>x</title></head><script>비밀</script><p>숲&amp;<b>생태</b></p>" });
    await textSettled();
    await call("POST", "/items/copy", { ids: [file.id], space: "me" });
    expect(await search("비밀")).toEqual([]);
    expect(await search("숲& 생태")).toHaveLength(2);
    expect(await search("(*")).toEqual([]);
  });

  test("뽑지 못하고 넘어간 것은 하루 정리가 마저 한다. 목록에는 뽑은 글을 싣지 않는다", async () => {
    const file = await world.upload(me(), "a.txt", { text: "씨앗" });
    await textSettled();
    await items().updateOne({ _id: file.id }, { $unset: { text: 1, indexed: 1 } });
    expect(await search("씨앗")).toEqual([]);
    await cleanAcademy(world.HOME);
    expect(await search("씨앗")).toHaveLength(1);
    const { body } = await call("GET", "/items?space=me");
    expect(JSON.stringify(body)).not.toContain("씨앗");
  });

  test("글자만 보기는 줄바꿈을 지키고, 읽을 수 없는 형식은 409다", async () => {
    const file = await world.upload(me(), "a.csv", { text: "이름,반\n가,1" });
    expect((await call("GET", `/items/${file.id}/text`)).body).toEqual({ text: "이름,반\n가,1", cut: false });
    const zip = await world.upload(me(), "a.zip");
    expect((await call("GET", `/items/${zip.id}/text`)).body.message).toBe("DRIVE_TEXT_FAILED");
  });
});

describe("워드 파일을 문서로", () => {
  /** 가짜 S3의 업로드는 글로 두므로, 워드 파일의 바이트는 저장된 자리에 바로 놓는다. */
  const uploadDocx = async (bytes, name = "안내.docx") => {
    const before = new Set(s3.files.keys());
    const { id } = await world.upload(me(), name);
    s3.files.set([...s3.files.keys()].find((key) => !before.has(key)), bytes);
    return (await call("GET", `/items/${id}/html`)).body;
  };

  test("제목·목록·표를 지킨 HTML을 준다", async () => {
    const { buffer } = exportMarkdown({ content: "# 바다 여행\n\n- 도시락\n- 물\n\n| 이름 | 반 |\n| --- | --- |\n| 가온 | 1 |\n", format: "docx" });
    const { html } = await uploadDocx(buffer);
    expect(html).toContain("<h1>바다 여행</h1>");
    expect(html).toMatch(/도시락/);
    expect(html).toMatch(/<table>.*가온.*<\/table>/s);
  });

  test("깨졌거나, 풀면 너무 커지는 파일은 읽지 않는다", async () => {
    expect(await uploadDocx(Buffer.from("워드 아님"))).toEqual({ message: "DRIVE_TEXT_FAILED" });
    const bomb = buildZip([{ name: "word/document.xml", data: Buffer.alloc(41 * 1024 * 1024) }]);
    expect(await uploadDocx(bomb, "큰 것.docx")).toEqual({ message: "DRIVE_TEXT_FAILED" });
  });
});

describe("작은 그림", () => {
  const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const thumbs = async (id) => (await call("GET", `/thumbs?space=me&ids=${id}`)).body.thumbs;

  test("그 버전의 그림만 보이고, 내용이 바뀌면 사라진다. 사본은 이어받는다", async () => {
    const file = await world.upload(me(), "a.txt");
    const put = (body, version = file.version) => call("PUT", `/items/${file.id}/thumb?version=${version}`, body);
    expect((await put(Buffer.from("<svg onload=1>"))).status).toBe(400);
    expect((await put(Buffer.concat([JPEG, Buffer.alloc(DRIVE_LIMITS.thumbBytes)]))).status).toBe(400);
    expect((await put(JPEG)).status).toBe(200);
    expect(await thumbs(file.id)).toEqual({ [file.id]: `data:image/jpeg;base64,${JPEG.toString("base64")}` });
    const copied = (await call("POST", "/items/copy", { ids: [file.id], space: "me" })).body.results[0].item;
    expect(copied.thumb).toBe(true);
    expect(Object.keys(await thumbs(copied.id))).toEqual([copied.id]);
    expect((await world.save(me(), file.id, "새것")).body.item.thumb).toBe(false);
    expect(await thumbs(file.id)).toEqual({});
    expect((await put(JPEG)).body.message).toBe("DRIVE_CHANGED");
  });
});

test("폴더째 올릴 때: 같은 이름의 폴더가 있으면 그것을 쓰고, 같은 이름의 파일이 있으면 (2)를 붙인다", async () => {
  const make = async (name) => (await call("POST", "/folders", { space: "me", name, reuse: true })).body.item;
  const first = await make("사진");
  expect((await make("사진")).id).toBe(first.id);
  await world.upload(me(), "자료");
  expect((await make("자료")).name).toBe("자료 (2)");
});
