/** 양식 첨부의 내용 조회(controllers/formFiles.js): 이 학원의 양식 파일만 내준다. */
import httpMocks from "node-mocks-http";
import { readDocument } from "../../src/controllers/formFiles.js";

const mockGetObject = jest.fn();
jest.mock("../../src/_s3/fileBucket.js", () => ({
  fileBucket: "files",
  fileS3: { getObject: (args) => ({ promise: () => mockGetObject(args) }) },
}));

const read = async (key) => {
  const res = httpMocks.createResponse();
  await readDocument({ user: { academyId: "home" }, query: { key } }, res);
  return res;
};
beforeEach(() => mockGetObject.mockReset());

test.each(["other/forms/a.xlsx", "home/posts/a.xlsx", "home/chat/a.xlsx", "home/forms/../posts/a.xlsx", "", undefined, ["home/forms/a.xlsx"]])(
  "%p는 내주지 않는다",
  async (key) => {
    expect((await read(key)).statusCode).toBe(400);
    expect(mockGetObject).not.toHaveBeenCalled();
  }
);

test("이 학원의 양식 파일은 내려받는 자료로 보낸다(브라우저가 열어 실행하지 않게)", async () => {
  mockGetObject.mockResolvedValue({ Body: Buffer.from("PK") });
  const res = await read("home/forms/a.xlsx");
  expect(res.statusCode).toBe(200);
  expect(res.getHeader("Content-Type")).toBe("application/octet-stream");
  expect(res.getHeader("X-Content-Type-Options")).toBe("nosniff");
  expect(mockGetObject).toHaveBeenCalledWith({ Bucket: "files", Key: "home/forms/a.xlsx" });
});

test("없는 파일은 404", async () => {
  mockGetObject.mockRejectedValue(Object.assign(new Error("없음"), { code: "NoSuchKey" }));
  expect((await read("home/forms/a.xlsx")).statusCode).toBe(404);
});
