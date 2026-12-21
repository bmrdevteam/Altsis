/**
 * /files/document/signed는 양식 첨부(forms/)만 서명한다(2026-12-19 점검).
 * 채팅·설문·웹앱·Alter 파일은 각자의 경로에서 권한을 확인한 뒤에만 열린다.
 */
import httpMocks from "node-mocks-http";

// jest.config의 resetMocks가 jest.fn 구현을 지우므로 보통 함수와 호출 기록을 쓴다.
const mockSigned = [];
jest.mock("../../src/_s3/fileBucket.js", () => ({
  fileS3: {},
  fileBucket: "test-bucket",
  signUrl: (key) => {
    mockSigned.push(key);
    return { preSignedUrl: "https://signed", expiryDate: new Date(0) };
  },
  signUrlForView: (key) => {
    mockSigned.push(key);
    return "https://view";
  },
}));

jest.mock("../../src/_s3/archiveMulter.js", () => ({
  archiveMulter: { single: jest.fn() },
}));

// formMulter의 isFormFileKey와 같은 규칙: {academyId}/forms/...
jest.mock("../../src/_s3/formMulter.js", () => ({
  formMulter: { single: jest.fn() },
  isFormFileKey: (key) => {
    const parts = String(key || "").split("/");
    return parts.length >= 3 && parts[1] === "forms";
  },
}));

import { signDocument } from "../../src/controllers/files.js";

const call = async (query) => {
  const req = httpMocks.createRequest({
    user: { auth: "member", academyId: "acad" },
    query: { fileName: "a.pdf", ...query },
  });
  const res = httpMocks.createResponse();
  await signDocument(req, res);
  return res;
};

describe("signDocument", () => {
  test.each([
    ["acad/chat/room1/1_x.pdf"],
    ["acad/survey/post1/1_x.pdf"],
    ["acad/apps/form1/1_x.pdf"],
    ["acad/alter/season1/1_x.pdf"],
    ["acad/posts/1_x.pdf"],
    ["acad/archive/x.pdf"],
    ["acad/backup/2026/users.json"],
    ["other/forms/1_x.pdf"],
    ["acad/forms/../chat/x.pdf"],
  ])("양식 첨부가 아닌 키(%s)는 내려받기·열람 모두 400", async (key) => {
    for (const view of [undefined, "true"]) {
      const res = await call({ key, ...(view ? { view } : {}) });
      expect(res._getStatusCode()).toBe(400);
    }
    expect(mockSigned).toEqual([]);
  });

  test("자기 학원의 양식 첨부는 내려받기와 열람 주소를 준다", async () => {
    mockSigned.length = 0;
    const download = await call({ key: "acad/forms/1_x.pdf" });
    expect(download._getStatusCode()).toBe(200);
    expect(download._getData().preSignedUrl).toBe("https://signed");

    const view = await call({ key: "acad/forms/1_x.pdf", view: "true" });
    expect(view._getStatusCode()).toBe(200);
    expect(view._getData().preSignedUrl).toBe("https://view");
  });
});
