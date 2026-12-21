const mockTryCommit = jest.fn();
const mockDelete = jest.fn();

jest.mock("../../src/log/logger.js", () => ({ logger: { error: jest.fn() } }));
jest.mock("../../src/_s3/fileBucket.js", () => ({
  fileS3: { deleteObject: (p) => ({ promise: () => mockDelete(p) }) },
  fileBucket: "file-bucket",
}));
jest.mock("../../src/_s3/appMulter.js", () => ({ appMulter: { single: jest.fn() } }));
jest.mock("../../src/services/academyStorage.js", () => ({
  tryCommitUpload: (...args) => mockTryCommit(...args),
}));

import httpMocks from "node-mocks-http";
import { commitStorage } from "../../src/controllers/altAppUploadSteps.js";

const run = async (req) => {
  const res = httpMocks.createResponse();
  const next = jest.fn();
  await commitStorage((r) => r.publicAcademyId)(req, res, next);
  return { res, next };
};

describe("commitStorage (웹앱 업로드 용량)", () => {
  test("공개 링크 업로드도 그 학원 용량에 넣고 다음 단계로", async () => {
    mockTryCommit.mockResolvedValue(true);
    const file = { key: "acad/apps/f1/1_x.png", size: 10 };
    const { next } = await run(httpMocks.createRequest({ file, publicAcademyId: "acad" }));
    expect(mockTryCommit).toHaveBeenCalledWith(expect.anything(), "acad", file);
    expect(next).toHaveBeenCalledWith();
  });

  test("한도를 넘으면(응답은 tryCommitUpload가 보냄) 다음 단계로 가지 않는다", async () => {
    mockTryCommit.mockResolvedValue(false);
    const { next } = await run(
      httpMocks.createRequest({ file: { key: "acad/apps/f1/1_x.png", size: 10 }, publicAcademyId: "acad" })
    );
    expect(next).not.toHaveBeenCalled();
  });

  test("용량 확인이 실패하면 올린 파일을 지우고 오류를 넘긴다", async () => {
    const boom = new Error("db down");
    mockTryCommit.mockRejectedValue(boom);
    const { next } = await run(
      httpMocks.createRequest({ file: { key: "acad/apps/f1/1_x.png", size: 10 }, publicAcademyId: "acad" })
    );
    expect(mockDelete).toHaveBeenCalledWith({ Bucket: "file-bucket", Key: "acad/apps/f1/1_x.png" });
    expect(next).toHaveBeenCalledWith(boom);
  });

  test("파일이 없으면 그대로 다음 단계(뒤에서 400)", async () => {
    const { next } = await run(httpMocks.createRequest({ publicAcademyId: "acad" }));
    expect(mockTryCommit).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith();
  });
});
