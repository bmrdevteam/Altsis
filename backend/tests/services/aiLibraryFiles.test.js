/** 라이브러리 파일: 글자 뽑기, 다시 읽기, 파일 바꾸기 권한, 원문 주소. */
const mockGetObject = jest.fn();
const mockDeleteObject = jest.fn();
const mockSignUrl = jest.fn();
const mockSignUrlForView = jest.fn();
const mockFindOne = jest.fn();
const mockRebuild = jest.fn();

jest.mock("../../src/log/logger.js", () => ({ logger: { info() {}, warn() {}, error() {} } }));
jest.mock("../../src/_s3/aiRefMulter.js", () => ({ schoolAiLibraryMulter: jest.fn() }));
jest.mock("../../src/services/academyStorage.js", () => ({ tryCommitUpload: async () => true }));
jest.mock("../../src/_s3/fileBucket.js", () => ({
  fileBucket: "bucket",
  fileS3: { getObject: (...a) => mockGetObject(...a), deleteObject: (...a) => mockDeleteObject(...a) },
  signUrl: (...a) => mockSignUrl(...a),
  signUrlForView: (...a) => mockSignUrlForView(...a),
}));
jest.mock("../../src/models/index.js", () => ({ AiLibraryItem: () => ({ findOne: (...a) => mockFindOne(...a) }), School: () => ({}) }));
jest.mock("../../src/services/aiLibraryChunks.js", () => ({ deleteChunksForItem: jest.fn(), rebuildChunksForItem: (...a) => mockRebuild(...a) }));

import { schoolAiLibraryMulter } from "../../src/_s3/aiRefMulter.js";
import { libraryFileUrl, readLibraryText, receiveLibraryFileReplace, receiveLibraryUpload, rereadLibraryItem } from "../../src/services/aiLibraryFiles.js";

const ID = "0123456789abcdef01234567";
const SCHOOL = { _id: "school1" };
const stored = (text) => mockGetObject.mockReturnValue({ promise: async () => ({ Body: Buffer.from(text, "utf8") }) });
const itemOf = (over = {}) => ({ _id: ID, school: "school1", kind: "learning", visibility: "school", owner: "u1", fileKey: "a/old.txt", fileName: "old.txt", content: "옛 글", skillTags: [], save: jest.fn(), ...over });
const resOf = () => {
  const res = { statusCode: 0, body: null };
  res.status = (code) => ((res.statusCode = code), res);
  res.send = (body) => ((res.body = body), res);
  return res;
};
const onError = (res, err) => res.status(err.status || 500).send({ message: err.message });
/** 폼에 파일이 온 것처럼 답하는 multer. */
const formWith = (file, body = {}) =>
  schoolAiLibraryMulter.mockReturnValue({
    single: () => (req, _res, next) => {
      Object.assign(req, { file, body, tmp: { key: "a/new.txt" } });
      next();
    },
  });

beforeEach(() => mockDeleteObject.mockReturnValue({ promise: async () => ({}) }));

describe("글자 뽑기", () => {
  test("지침은 화면의 글 칸과 같은 길이(8,000자)까지만 읽고 잘렸다고 알린다", async () => {
    const read = await readLibraryText(Buffer.from("가".repeat(9000)), { name: "지침.md", kind: "instruction" });
    expect(read.content.length).toBeLessThanOrEqual(8001);
    expect(read.extractNotice).toMatchObject({ code: "EXTRACT_TRUNCATED", params: { n: 8000 } });
  });

  test("깨진 파일은 오류 대신 빈 글자와 알림으로 돌려준다", async () => {
    const read = await readLibraryText(Buffer.from("not a hwp"), { name: "공문.hwp", mimeType: "application/octet-stream" });
    expect(read).toMatchObject({ content: "", extractNotice: { code: "EXTRACT_EMPTY" } });
  });
});

describe("파일로 올리기", () => {
  test("저장하지 못하면 받은 파일을 지운다", async () => {
    stored("글");
    formWith({ originalname: "규정.txt", size: 3, mimetype: "text/plain" }, { kind: "instruction", visibility: "school" });
    const res = resOf();
    await receiveLibraryUpload({ user: { academyId: "a", _id: "t1" } }, res, { school: SCHOOL, isStaff: false, onError });
    expect(res.statusCode).toBe(403);
    expect(mockDeleteObject).toHaveBeenCalledWith({ Bucket: "bucket", Key: "a/new.txt" });
  });
});

describe("파일 바꾸기", () => {
  const req = (user) => ({ params: { itemId: ID }, user: { academyId: "a", _id: user } });

  test("고칠 수 없는 사람의 파일은 받기 전에 거절한다", async () => {
    mockFindOne.mockResolvedValue(itemOf());
    await expect(receiveLibraryFileReplace(req("t1"), resOf(), { school: SCHOOL, isStaff: false, onError })).rejects.toMatchObject({ status: 403 });
    expect(schoolAiLibraryMulter).not.toHaveBeenCalled();
  });

  test("파일과 글자만 바뀌고, 옛 파일은 저장한 뒤 지운다", async () => {
    const item = itemOf({ title: "체험학습 규정", skillTags: ["document-draft"] });
    mockFindOne.mockResolvedValue(item);
    stored("새 글");
    formWith({ originalname: "새 규정.txt", size: 7, mimetype: "text/plain" });
    const res = resOf();
    await receiveLibraryFileReplace(req("admin"), res, { school: SCHOOL, isStaff: true, onError });
    expect(res.statusCode).toBe(200);
    expect(item).toMatchObject({ title: "체험학습 규정", skillTags: ["document-draft"], content: "새 글", fileName: "새 규정.txt", fileKey: "a/new.txt" });
    expect(mockRebuild).toHaveBeenCalled();
    expect(mockDeleteObject.mock.calls).toEqual([[{ Bucket: "bucket", Key: "a/old.txt" }]]);
  });

  test("저장이 실패하면 옛 파일을 두고 새 파일을 지운다", async () => {
    mockFindOne.mockResolvedValue(itemOf({ save: jest.fn().mockRejectedValue(new Error("db")) }));
    stored("새 글");
    formWith({ originalname: "새 규정.txt", size: 7, mimetype: "text/plain" });
    const res = resOf();
    await receiveLibraryFileReplace(req("admin"), res, { school: SCHOOL, isStaff: true, onError });
    expect(res.statusCode).toBe(500);
    expect(mockDeleteObject.mock.calls).toEqual([[{ Bucket: "bucket", Key: "a/new.txt" }]]);
  });
});

describe("글자 다시 읽기", () => {
  const target = { academyId: "a", school: SCHOOL, user: { _id: "admin" }, isStaff: true, itemId: ID };

  test("원문에서 다시 읽은 글로 바꾼다", async () => {
    const item = itemOf();
    mockFindOne.mockResolvedValue(item);
    stored("다시 읽은 글");
    await rereadLibraryItem(target);
    expect(item.content).toBe("다시 읽은 글");
    expect(item.save).toHaveBeenCalled();
  });

  test("읽은 글자가 없으면 있던 글을 지우지 않는다", async () => {
    const item = itemOf();
    mockFindOne.mockResolvedValue(item);
    stored("   ");
    await expect(rereadLibraryItem(target)).rejects.toMatchObject({ status: 400, code: "EXTRACT_EMPTY" });
    expect(item.content).toBe("옛 글");
    expect(item.save).not.toHaveBeenCalled();
  });
});

describe("원문 주소", () => {
  const found = (item) => mockFindOne.mockReturnValue({ lean: async () => item });
  const target = { academyId: "a", schoolId: "school1", userId: "t1", itemId: ID, view: true };

  test("남의 「내 자료」는 원문도 볼 수 없다", async () => {
    found(itemOf({ visibility: "personal", owner: "u1", fileName: "규정.pdf" }));
    await expect(libraryFileUrl(target)).rejects.toMatchObject({ status: 404 });
    expect(mockSignUrlForView).not.toHaveBeenCalled();
  });

  test("PDF만 브라우저에서 열고 나머지는 내려받는다", async () => {
    mockSignUrlForView.mockReturnValue("view-url");
    mockSignUrl.mockReturnValue({ preSignedUrl: "down-url" });
    found(itemOf({ fileName: "규정.PDF" }));
    expect(await libraryFileUrl(target)).toBe("view-url");
    expect(mockSignUrlForView).toHaveBeenCalledWith("a/old.txt", 300, "application/pdf");
    found(itemOf({ fileName: "공문.hwp" }));
    expect(await libraryFileUrl(target)).toBe("down-url");
  });
});
