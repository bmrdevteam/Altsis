import { copyAlterAttachmentToForm, isOwnAlterAttachmentKey } from "../../src/services/alterAttachmentToForm.js";

const KEY = "acad/alter/season1/20261212_abc.jpg";
const deps = (over = {}) => {
  const calls = [];
  return {
    calls,
    findOwnerOf: async () => ({ user: "u1", name: "영수증.jpg", mimeType: "image/jpeg" }),
    head: async () => ({ size: 1234, contentType: "image/jpeg" }),
    copy: async (from, to) => calls.push(["copy", from, to]),
    chargeStorage: async (bytes) => calls.push(["charge", bytes]),
    now: new Date("2026-12-12T00:05:07.000Z"), // 서울 09:05:07 — 경로의 시각은 학교 시간대(없으면 서울)
    ...over,
  };
};

describe("Alter 첨부를 양식 파일 칸으로", () => {
  test("본인 대화 첨부를 forms 경로로 복사하고 양식 첨부와 같은 모양을 돌려준다", async () => {
    const d = deps();
    const out = await copyAlterAttachmentToForm({ academyId: "acad", userId: "u1", seasonId: "season1", key: KEY }, d);
    expect(out).toMatchObject({ originalName: "영수증.jpg", mimeType: "image/jpeg", size: 1234 });
    expect(out.key).toMatch(/^acad\/forms\/20261212090507_[0-9A-Za-z]{12}\.jpg$/);
    expect(d.calls).toEqual([["charge", 1234], ["copy", KEY, out.key]]);
  });

  test("다른 학원·학기 경로나 남의 대화 첨부는 복사하지 않는다", async () => {
    expect(isOwnAlterAttachmentKey("other/alter/season1/x.jpg", "acad", "season1")).toBe(false);
    expect(isOwnAlterAttachmentKey("acad/alter/season2/x.jpg", "acad", "season1")).toBe(false);
    expect(isOwnAlterAttachmentKey("acad/alter/season1/../forms/x", "acad", "season1")).toBe(false);
    const d = deps({ findOwnerOf: async () => ({ user: "u2" }) });
    await expect(copyAlterAttachmentToForm({ academyId: "acad", userId: "u1", seasonId: "season1", key: KEY }, d)).rejects.toMatchObject({ status: 404 });
    expect(d.calls).toEqual([]);
  });
});
