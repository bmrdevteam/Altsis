import { carriedTextAttachments, readTextAttachments } from "../../src/services/alterCarriedAttachments.js";

const csv = (text) => async () => ({ Body: Buffer.from(text, "utf8") });

describe("앞 턴 글 첨부 다시 읽기(services/alterCarriedAttachments)", () => {
  test("이 학원 Alter 경로의 글 파일만 다시 읽고, 다른 학원·이미지·경로 넘김은 뺀다", async () => {
    const out = await readTextAttachments(
      [
        { kind: "text", name: "성취도.csv", mimeType: "text/csv", key: "acad1/alter/s1/1_a.csv" },
        { kind: "text", name: "남의 것.csv", mimeType: "text/csv", key: "acad2/alter/s1/1_b.csv" },
        { kind: "text", name: "넘김.csv", mimeType: "text/csv", key: "acad1/alter/../acad2/x.csv" },
        { kind: "image", name: "사진.png", mimeType: "image/png", key: "acad1/alter/s1/2.png" },
      ],
      "acad1",
      { getObject: csv("이름,성취도\n김하늘,A") }
    );
    expect(out).toEqual([{ kind: "text", name: "성취도.csv", text: "이름,성취도\n김하늘,A", carried: true }]);
  });

  test("읽지 못한 파일은 빼고 턴은 그대로 돈다", async () => {
    const getObject = async () => {
      throw new Error("NoSuchKey");
    };
    const out = await readTextAttachments([{ kind: "text", name: "a.csv", mimeType: "text/csv", key: "acad1/alter/s1/a.csv" }], "acad1", { getObject });
    expect(out).toEqual([]);
  });

  test("새 대화이거나 이번 턴에 글 첨부가 있으면 앞 턴 것을 찾지 않는다", async () => {
    const getObject = jest.fn();
    expect(await carriedTextAttachments({ academyId: "acad1", userId: "u1", conversationId: null, getObject })).toEqual([]);
    expect(
      await carriedTextAttachments({
        academyId: "acad1",
        userId: "u1",
        conversationId: "0123456789abcdef01234567",
        attachments: [{ kind: "text", name: "새 표.csv" }],
        getObject,
      })
    ).toEqual([]);
    expect(getObject).not.toHaveBeenCalled();
  });
});
