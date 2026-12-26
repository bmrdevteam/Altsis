import {
  processAlterUpload,
  resolveAlterMime,
  attachmentsToSourceText,
} from "../../src/services/alterAttachments.js";

describe("alterAttachments", () => {
  test("resolveAlterMime prefers extension", () => {
    expect(resolveAlterMime("application/octet-stream", "note.md")).toBe(
      "text/markdown"
    );
    expect(resolveAlterMime("application/octet-stream", "a.pdf")).toBe(
      "application/pdf"
    );
    expect(resolveAlterMime("image/png", "x.png")).toBe("image/png");
  });

  test("processAlterUpload extracts plain text", async () => {
    const result = await processAlterUpload({
      buffer: Buffer.from("hello alter", "utf8"),
      mimeType: "text/plain",
      originalName: "a.txt",
      fileKey: "acad/alter/s/a.txt",
      fileSize: 11,
    });
    expect(result.kind).toBe("text");
    expect(result.text).toContain("hello alter");
    expect(result.key).toBe("acad/alter/s/a.txt");
  });

  test("processAlterUpload keeps image as key", async () => {
    const result = await processAlterUpload({
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      mimeType: "image/png",
      originalName: "pic.png",
      fileKey: "acad/alter/s/pic.png",
      fileSize: 4,
    });
    expect(result).toMatchObject({
      kind: "image",
      mimeType: "image/png",
      key: "acad/alter/s/pic.png",
      name: "pic.png",
    });
  });

  test("processAlterUpload rejects empty text", async () => {
    await expect(
      processAlterUpload({
        buffer: Buffer.from("   \n\t  ", "utf8"),
        mimeType: "text/plain",
        originalName: "empty.txt",
        fileKey: "acad/alter/s/empty.txt",
        fileSize: 6,
      })
    ).rejects.toMatchObject({ code: "EMPTY_TEXT" });
  });

  test("processAlterUpload rejects short PDF extract as scan", async () => {
    const extractor = await import("../../src/utils/documentText.js");
    const spy = jest.spyOn(extractor, "documentText").mockResolvedValue("짧음");
    try {
      await expect(
        processAlterUpload({
          buffer: Buffer.from("fake"),
          mimeType: "application/pdf",
          originalName: "scan.pdf",
          fileKey: "acad/alter/s/scan.pdf",
          fileSize: 4,
        })
      ).rejects.toMatchObject({ code: "SCAN_PDF" });
    } finally {
      spy.mockRestore();
    }
  });

  test("attachmentsToSourceText joins text attachments", () => {
    const text = attachmentsToSourceText([
      { kind: "text", name: "a.txt", text: "one" },
      { kind: "image", name: "b.png", key: "k" },
      { kind: "text", name: "c.md", text: "two" },
    ]);
    expect(text).toContain("### a.txt");
    expect(text).toContain("one");
    expect(text).toContain("### c.md");
    expect(text).not.toContain("b.png");
  });
});

describe("scopeAlterAttachments", () => {
  let scopeAlterAttachments;
  beforeAll(async () => {
    ({ scopeAlterAttachments } = await import("../../src/services/alterAttachments.js"));
  });

  test("이 학원의 Alter 첨부 이미지만 남기고 글 첨부는 그대로 둔다", () => {
    const own = { kind: "image", key: "a1/alter/s1/1_x.png" };
    const text = { kind: "text", name: "메모", text: "내용" };
    const kept = scopeAlterAttachments(
      [
        own,
        { kind: "image", key: "b2/alter/s1/1_y.png" },
        { kind: "image", key: "a1/archive/1_z.png" },
        { kind: "image", key: "a1/alter/../b2/alter/s1/1_y.png" },
        { kind: "image" },
        text,
      ],
      "a1"
    );
    expect(kept).toEqual([own, text]);
  });

  test("학원을 모르면 이미지를 하나도 넘기지 않는다", () => {
    expect(scopeAlterAttachments([{ kind: "image", key: "undefined/alter/x.png" }], undefined)).toEqual([]);
    expect(scopeAlterAttachments("nope", "a1")).toEqual([]);
  });
});

describe("엑셀·한글 첨부", () => {
  const upload = (originalName, buffer) => processAlterUpload({ buffer, mimeType: "application/octet-stream", originalName, fileKey: "k", fileSize: buffer.length });
  test("옛 엑셀은 무엇으로 저장할지 알린다", async () => {
    await expect(upload("표.xls", Buffer.from("x"))).rejects.toMatchObject({ code: "OLD_FORMAT", message: expect.stringContaining(".xlsx로 저장") });
  });
  test("깨진 한글 파일은 읽지 못했다고 알린다", async () => {
    await expect(upload("안내.hwp", Buffer.from("x"))).rejects.toMatchObject({ status: 400 });
  });
  test("CP949 CSV를 읽는다", async () => {
    await expect(upload("표.csv", Buffer.from([0xb0, 0xa1, 0xbf, 0xc2, 0x2c, 0x39]))).resolves.toMatchObject({ kind: "text", text: "가온,9" });
  });
});
