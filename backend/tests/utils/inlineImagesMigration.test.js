import mongoose from "mongoose";
import {
  isLocalMongoUri,
  parseArgs,
  migrateInlineImages,
} from "../../src/services/inlineImageMigration.js";

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const fakeDb = (docs) => {
  const updates = [];
  const collection = (name) => ({
    find: () => ({
      async *[Symbol.asyncIterator]() {
        yield* docs[name];
      },
    }),
    updateOne: async (filter, update) => {
      updates.push({ name, filter, update });
      return { matchedCount: 1 };
    },
  });
  return { db: { collection }, updates };
};

describe("inlineImagesToUploads migration", () => {
  test("isLocalMongoUri only accepts loopback hosts", () => {
    expect(isLocalMongoUri("mongodb://127.0.0.1:27017/bmr-db")).toBe(true);
    expect(isLocalMongoUri("mongodb://localhost/bmr-db")).toBe(true);
    expect(isLocalMongoUri("mongodb://u:p@localhost:1,127.0.0.1:2/x")).toBe(true);
    expect(isLocalMongoUri("mongodb://localhost:1,db.example.com:2/x")).toBe(false);
    expect(isLocalMongoUri("mongodb+srv://u:p@cluster.mongodb.net/x")).toBe(false);
    expect(isLocalMongoUri(undefined)).toBe(false);
  });

  test("parseArgs", () => {
    expect(parseArgs(["--uri", "u", "--academy", "a", "--server-url", "s", "--dry-run"])).toEqual({
      uri: "u",
      academyId: "a",
      serverUrl: "s",
      dryRun: true,
      allowRemote: false,
    });
    expect(() => parseArgs(["--nope"])).toThrow();
  });

  const formId = new mongoose.Types.ObjectId();
  const docs = () => ({
    altforms: [
      {
        _id: formId,
        fields: [
          { _id: "t", type: "text", content: PNG },
          { _id: "doc", type: "docResponse", content: `<p>logo</p><img src="${PNG}">` },
        ],
      },
    ],
    altsheetrows: [
      { _id: 1, form: formId, data: { doc: `<img src="${PNG}"> ![](${PNG})`, t: PNG } },
      { _id: 2, form: formId, data: { doc: "<p>no image</p>" } },
    ],
  });

  test("dry run reports without uploading or writing", async () => {
    const { db, updates } = fakeDb(docs());
    const upload = jest.fn();
    const report = await migrateInlineImages({
      db, academyId: "bmr", serverUrl: "https://h", dryRun: true, upload, log: () => {},
    });
    expect(updates).toEqual([]);
    expect(upload).not.toHaveBeenCalled();
    expect(report.forms).toMatchObject({ updated: 1, images: 1 });
    expect(report.rows).toMatchObject({ scanned: 2, updated: 1, images: 2 });
    expect(report.uniqueImages).toBe(1);
  });

  test("uploads each image once and rewrites only docResponse/template content", async () => {
    const { db, updates } = fakeDb(docs());
    const upload = jest.fn(async () => {});
    await migrateInlineImages({
      db, academyId: "bmr", serverUrl: "https://h", dryRun: false, upload, log: () => {},
    });
    expect(upload).toHaveBeenCalledTimes(1);
    const [key] = upload.mock.calls[0];
    expect(key).toMatch(/^bmr\/posts\/inline_[0-9a-f]{32}\.png$/);
    const url = `https://h/api/posts/file/view?key=${encodeURIComponent(key)}`;

    const formUpdate = updates.find((u) => u.name === "altforms");
    expect(formUpdate.update.$set).toEqual({ "fields.1.content": `<p>logo</p><img src="${url}">` });
    expect(formUpdate.filter["fields.1._id"]).toBe("doc");

    const rowUpdate = updates.find((u) => u.name === "altsheetrows");
    expect(rowUpdate.update.$set).toEqual({ "data.doc": `<img src="${url}"> ![](${url})` });
    // 읽은 값이 그대로일 때만 쓴다; 비-docResponse 필드(t)는 건드리지 않는다
    expect(rowUpdate.filter["data.doc"]).toContain("data:image/png");
    expect(rowUpdate.update.$set["data.t"]).toBeUndefined();
  });
});
