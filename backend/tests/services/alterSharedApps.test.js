/**
 * Alter 웹 앱 학교 안 링크(2026-12-19 사용자: 공유는 학교 안 링크로).
 * 링크는 만든 사람 자신의 그 학교 대화에 저장된 앱 초안으로만 만들고, 그 학교에 등록된 사람만 연다.
 */
const mockConversations = jest.fn();
const mockMessages = jest.fn();
const mockShared = {
  findOne: jest.fn(),
  create: jest.fn(),
  findById: jest.fn(),
  findOneAndUpdate: jest.fn(),
};
const chain = (value) => {
  const out = {};
  for (const key of ["select", "sort", "limit"]) out[key] = () => out;
  out.lean = async () => value;
  return out;
};

jest.mock("../../src/models/AlterConversation.js", () => ({
  AlterConversation: () => ({ find: (...args) => chain(mockConversations(...args)) }),
}));
jest.mock("../../src/models/AlterMessage.js", () => ({
  AlterMessage: () => ({ find: (...args) => chain(mockMessages(...args)) }),
}));
jest.mock("../../src/models/AlterSharedApp.js", () => ({
  AlterSharedApp: () => ({
    findOne: (...args) => chain(mockShared.findOne(...args)),
    create: (...args) => mockShared.create(...args),
    findById: (...args) => chain(mockShared.findById(...args)),
    findOneAndUpdate: (...args) => mockShared.findOneAndUpdate(...args),
  }),
}));

import { createSharedApp, openSharedApp, revokeSharedApp } from "../../src/services/alterSharedApps.js";

const SCHOOL = "5f1b2c3d4e5f6a7b8c9d0e1f";
const OTHER = "6f1b2c3d4e5f6a7b8c9d0e1f";
const APP = "<!doctype html><html><body><h1>성경 읽기</h1></body></html>";
const owner = { _id: "aaaaaaaaaaaaaaaaaaaaaaaa", userName: "조은길", schools: [{ school: SCHOOL }] };
const colleague = { _id: "bbbbbbbbbbbbbbbbbbbbbbbb", schools: [{ school: SCHOOL }] };
const outsider = { _id: "cccccccccccccccccccccccc", schools: [{ school: OTHER }] };

beforeEach(() => {
  jest.clearAllMocks();
  mockConversations.mockReturnValue([{ _id: "c1" }]);
  mockMessages.mockReturnValue([{ draft: { title: "성경 읽기 앱", content: `${APP}\n`, docType: "web", version: 2 } }]);
  mockShared.findOne.mockReturnValue(null);
  mockShared.create.mockResolvedValue({ _id: "dddddddddddddddddddddddd" });
});

describe("학교 안 링크 만들기", () => {
  it("만든 사람 대화의 앱 초안과 같은 HTML이면 그 초안을 복사해 링크를 만든다", async () => {
    const out = await createSharedApp({ academyId: "a", user: owner, schoolId: SCHOOL, title: "성경 읽기 앱", html: APP });
    expect(out).toEqual({ _id: "dddddddddddddddddddddddd" });
    expect(mockShared.create).toHaveBeenCalledWith(expect.objectContaining({ school: SCHOOL, owner: owner._id, title: "성경 읽기 앱", html: APP, version: 2, ownerName: "조은길" }));
    expect(mockMessages.mock.calls[0][0]).toMatchObject({ role: "assistant", "draft.docType": "web", "draft.title": "성경 읽기 앱" });
  });

  it("대화에 없는 HTML(화면이 바꿔 보낸 것)은 링크로 만들지 않는다", async () => {
    await expect(createSharedApp({ academyId: "a", user: owner, schoolId: SCHOOL, title: "성경 읽기 앱", html: "<html>가짜</html>" })).rejects.toMatchObject({ status: 404 });
    expect(mockShared.create).not.toHaveBeenCalled();
  });

  it("등록되지 않은 학교의 링크는 만들 수 없다", async () => {
    await expect(createSharedApp({ academyId: "a", user: owner, schoolId: OTHER, title: "성경 읽기 앱", html: APP })).rejects.toMatchObject({ status: 403 });
  });

  it("같은 앱 같은 판의 켜 있는 링크가 있으면 다시 쓴다", async () => {
    mockShared.findOne.mockReturnValue({ _id: "eeeeeeeeeeeeeeeeeeeeeeee", html: APP });
    const out = await createSharedApp({ academyId: "a", user: owner, schoolId: SCHOOL, title: "성경 읽기 앱", html: APP });
    expect(out).toEqual({ _id: "eeeeeeeeeeeeeeeeeeeeeeee" });
    expect(mockShared.create).not.toHaveBeenCalled();
  });
});

describe("학교 안 링크 열기와 끄기", () => {
  const row = { _id: "dddddddddddddddddddddddd", school: SCHOOL, owner: owner._id, ownerName: "조은길", title: "성경 읽기 앱", html: APP, version: 2, revokedAt: null };

  it("같은 학교 사람은 열고, 다른 학교 사람은 열지 못한다", async () => {
    mockShared.findById.mockReturnValue(row);
    await expect(openSharedApp({ academyId: "a", user: colleague, id: row._id })).resolves.toMatchObject({ title: "성경 읽기 앱", isOwner: false, revoked: false });
    await expect(openSharedApp({ academyId: "a", user: outsider, id: row._id })).rejects.toMatchObject({ status: 403 });
  });

  it("꺼진 링크는 만든 사람만 본다", async () => {
    mockShared.findById.mockReturnValue({ ...row, revokedAt: new Date() });
    await expect(openSharedApp({ academyId: "a", user: colleague, id: row._id })).rejects.toMatchObject({ status: 404 });
    await expect(openSharedApp({ academyId: "a", user: owner, id: row._id })).resolves.toMatchObject({ isOwner: true, revoked: true });
  });

  it("끄기는 만든 사람의 켜 있는 링크만 끈다", async () => {
    mockShared.findOneAndUpdate.mockResolvedValue(null);
    await expect(revokeSharedApp({ academyId: "a", user: colleague, id: row._id })).rejects.toMatchObject({ status: 404 });
    expect(mockShared.findOneAndUpdate.mock.calls[0][0]).toMatchObject({ owner: colleague._id, revokedAt: null });
  });
});
