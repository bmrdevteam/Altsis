/**
 * 화면이 보낸 파일 키로 주소를 만드는 다른 자리(채팅·글 첨부·문서 발급본)도 자기 학원의 그 폴더 파일만 연다(#2783).
 */
import { chatAttachmentInput, viewableChatAttachment } from "../../src/services/chatAttachment.js";
import { copyIssueFiles } from "../../src/services/docIssue.js";
import { canSignPostFile } from "../../src/services/postFileAccess.js";
import { isAcademyFileKey } from "../../src/utils/academyFileKey.js";

jest.mock("../../src/_s3/fileBucket.js", () => ({ fileS3: {}, fileBucket: "b", signUrlForView: (key) => `view:${key}` }));
jest.mock("../../src/models/index.js", () => {
  const query = { select: () => query, limit: () => query, lean: async () => [{ _id: "post1" }] };
  return { Post: () => ({ find: () => query }) };
});
jest.mock("../../src/services/livePostBoard.js", () => ({ readablePostIds: async (academyId, ids) => new Set(ids) }));

const academyId = "acad";
const file = (key) => ({ url: "u", fileName: "a.png", fileSize: 1, mimeType: "image/png", key });

test("학원·폴더·경로 모양이 모두 맞는 키만 자기 파일이다", () => {
  expect(isAcademyFileKey("acad", "archive", "acad/archive/1.png")).toBe(true);
  for (const key of ["acad2/archive/1.png", "acad/archive", "acad/archive/", "acad/archive//1", "acad/archive/../x/1", "acad/archives/1", ["acad/archive/1"], null]) {
    expect(isAcademyFileKey("acad", "archive", key)).toBe(false);
  }
  expect(isAcademyFileKey(undefined, "archive", "undefined/archive/1.png")).toBe(false);
});

describe("채팅 첨부", () => {
  const input = (attachment) => chatAttachmentInput({ academyId, roomId: "room1", attachment });

  test("이 방에 올린 파일과 첨부 없는 메시지는 그대로 보낸다", () => {
    expect(input(undefined)).toEqual({});
    expect(input({ ...file("acad/chat/room1/1.png"), extra: 1 })).toEqual({ attachment: file("acad/chat/room1/1.png") });
  });

  test.each(["other/chat/room1/1.png", "acad/chat/room2/1.png", "acad/archive/1.png", "acad/chat/room1/../../archive/1.png", undefined, null, ""])("이 방의 파일이 아니거나 키가 없으면 400(%s)", (key) => {
    expect(input(file(key)).error.status).toBe(400);
  });

  test("보여 줄 때는 이 학원의 채팅 파일에만 주소를 붙인다", () => {
    expect(viewableChatAttachment(academyId, file("acad/chat/room9/1.png")).url).toBe("view:acad/chat/room9/1.png");
    for (const key of ["other/chat/room1/1.png", "acad/archive/1.png"]) expect(viewableChatAttachment(academyId, file(key)).url).toBe("u");
  });
});

test("글 첨부: 읽을 수 있는 글에 적혀 있어도 이 학원의 글 첨부가 아니면 내주지 않는다", async () => {
  expect(await canSignPostFile({ academyId }, "acad/posts/1.pdf")).toBe(true);
  expect(await canSignPostFile({ academyId }, "other/posts/1.pdf")).toBe(false);
  expect(await canSignPostFile({ academyId }, "acad/archive/1.pdf")).toBe(false);
});

test("문서 발급: 이 학원의 기록 파일만 사본을 뜬다", async () => {
  const formArchive = [{ label: "기록", fields: [{ label: "사진", type: "file-image" }, { label: "서류", type: "file" }] }];
  const archive = { 기록: { 사진: file("acad/archive/1.png"), 서류: file("other/archive/2.pdf") } };
  const copied = [];
  const out = await copyIssueFiles({ academyId, issueId: "i", archive, formArchive, copy: async (from) => copied.push(from) });
  expect(copied).toEqual(["acad/archive/1.png"]);
  expect(out.files.map((one) => one.key)).toEqual(["acad/docissue/i/0.png"]);
});
