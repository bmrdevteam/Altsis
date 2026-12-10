import {
  DEFAULT_FILE_CELL_MAX,
  FILE_CELL_MAX_LIMIT,
  MAX_FILE_CELL_BYTES,
  fileCellAcceptAttr,
  isImageFileCellItem,
  normalizeFileCellValue,
  resolveFileCellMax,
  summarizeFileCellValue,
  validateFileCellUpload,
} from "./fileCell";

describe("normalizeFileCellValue", () => {
  it("returns an empty list for non-arrays", () => {
    expect(normalizeFileCellValue(undefined)).toEqual([]);
    expect(normalizeFileCellValue("text")).toEqual([]);
    expect(normalizeFileCellValue({ key: "a", originalName: "a" })).toEqual([]);
  });

  it("keeps only valid file items", () => {
    const good = { key: "1/forms/a.png", originalName: "a.png" };
    expect(
      normalizeFileCellValue([
        good,
        null,
        { key: "", originalName: "x" },
        { key: "k" },
      ]),
    ).toEqual([good]);
  });
});

describe("isImageFileCellItem", () => {
  it("detects images by mime or extension", () => {
    expect(
      isImageFileCellItem({ originalName: "a.bin", mimeType: "image/png" }),
    ).toBe(true);
    expect(isImageFileCellItem({ originalName: "photo.JPG" })).toBe(true);
    expect(
      isImageFileCellItem({
        originalName: "doc.pdf",
        mimeType: "application/pdf",
      }),
    ).toBe(false);
  });
});

describe("resolveFileCellMax", () => {
  it("falls back to the default for empty or invalid values", () => {
    expect(resolveFileCellMax(undefined)).toBe(DEFAULT_FILE_CELL_MAX);
    expect(resolveFileCellMax(0)).toBe(DEFAULT_FILE_CELL_MAX);
    expect(resolveFileCellMax("abc")).toBe(DEFAULT_FILE_CELL_MAX);
  });

  it("clamps to the upper limit", () => {
    expect(resolveFileCellMax(3)).toBe(3);
    expect(resolveFileCellMax(999)).toBe(FILE_CELL_MAX_LIMIT);
  });
});

describe("fileCellAcceptAttr", () => {
  it("limits the picker only in image mode", () => {
    expect(fileCellAcceptAttr("image")).toContain("image/png");
    expect(fileCellAcceptAttr("any")).toBeUndefined();
    expect(fileCellAcceptAttr(undefined)).toBeUndefined();
  });
});

describe("validateFileCellUpload", () => {
  const base = { accept: "any" as const, currentCount: 0, maxFiles: 2 };

  it("accepts a normal file", () => {
    expect(
      validateFileCellUpload(
        { name: "a.pdf", size: 10, type: "application/pdf" },
        base,
      ),
    ).toBeNull();
  });

  it("rejects when the cell is full", () => {
    expect(
      validateFileCellUpload(
        { name: "a.pdf", size: 10, type: "application/pdf" },
        { ...base, currentCount: 2 },
      ),
    ).toMatch("최대 2개");
  });

  it("rejects files over 20MB", () => {
    expect(
      validateFileCellUpload(
        {
          name: "big.zip",
          size: MAX_FILE_CELL_BYTES + 1,
          type: "application/zip",
        },
        base,
      ),
    ).toMatch("20MB");
  });

  it("rejects non-images in image mode", () => {
    expect(
      validateFileCellUpload(
        { name: "a.pdf", size: 10, type: "application/pdf" },
        { ...base, accept: "image" },
      ),
    ).toMatch("이미지 파일");
    expect(
      validateFileCellUpload(
        { name: "a.png", size: 10, type: "image/png" },
        { ...base, accept: "image" },
      ),
    ).toBeNull();
  });
});

describe("summarizeFileCellValue", () => {
  it("summarizes file lists by name", () => {
    expect(
      summarizeFileCellValue([
        { key: "k1", originalName: "a.pdf" },
        { key: "k2", originalName: "b.png" },
      ]),
    ).toBe("첨부 2개: a.pdf, b.png");
  });

  it("returns null for other values", () => {
    expect(summarizeFileCellValue("text")).toBeNull();
    expect(summarizeFileCellValue([])).toBeNull();
    expect(summarizeFileCellValue(["a", "b"])).toBeNull();
  });
});
