/**
 * 기안문 base64 이미지 → 업로드 URL 마이그레이션 본체.
 * 실행은 src/migrations/inlineImagesToUploads.js (CLI) 참고.
 */
import {
  findInlineImages,
  decodeInlineImage,
  inlineImageKey,
  inlineImageViewUrl,
  replaceInlineImages,
} from "../utils/inlineImages.js";

const ROW_FIELD_TYPES = new Set(["docResponse"]);
const FORM_FIELD_TYPES = new Set(["docResponse", "content"]);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export const parseArgs = (argv) => {
  const args = { dryRun: false, allowRemote: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--dry-run") args.dryRun = true;
    else if (a === "--allow-remote") args.allowRemote = true;
    else if (a === "--uri") args.uri = argv[(i += 1)];
    else if (a === "--academy") args.academyId = argv[(i += 1)];
    else if (a === "--server-url") args.serverUrl = argv[(i += 1)];
    else throw new Error(`알 수 없는 인자: ${a}`);
  }
  return args;
};

/** mongodb://user:pw@host1:27017,host2/db → 모든 호스트가 로컬인지 */
export const isLocalMongoUri = (uri) => {
  const m = /^mongodb:\/\/(?:[^@/]*@)?([^/?]+)/.exec(String(uri || ""));
  if (!m) return false; // mongodb+srv 는 항상 원격
  return m[1]
    .split(",")
    .map((h) => (h.startsWith("[") ? h.slice(0, h.indexOf("]") + 1) : h.split(":")[0]))
    .every((h) => LOCAL_HOSTS.has(h));
};

/**
 * @param {{ db: import("mongodb").Db, academyId: string, serverUrl: string, dryRun: boolean,
 *   upload: (key: string, decoded: object) => Promise<void>, log?: (msg: string) => void }} opts
 */
export const migrateInlineImages = async ({
  db,
  academyId,
  serverUrl,
  dryRun,
  upload,
  log = console.log,
}) => {
  const report = {
    dryRun,
    forms: { scanned: 0, updated: 0, images: 0, bytesBefore: 0, bytesSaved: 0 },
    rows: { scanned: 0, updated: 0, images: 0, bytesBefore: 0, bytesSaved: 0, skippedConcurrent: 0 },
    uniqueImages: 0,
    uploadBytes: 0,
    unsupported: 0,
  };
  /** dataUrl → 보기 URL (실행 내 중복 업로드 방지) */
  const urlByDataUrl = new Map();
  const seenKeys = new Set();

  const resolveImages = async (text) => {
    for (const image of findInlineImages(text)) {
      if (urlByDataUrl.has(image.dataUrl)) continue;
      const decoded = decodeInlineImage(image);
      if (!decoded) {
        report.unsupported += 1;
        continue;
      }
      const key = inlineImageKey(academyId, decoded);
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        report.uniqueImages += 1;
        report.uploadBytes += decoded.buffer.length;
        if (!dryRun) await upload(key, decoded);
      }
      urlByDataUrl.set(image.dataUrl, inlineImageViewUrl(serverUrl, key));
    }
  };

  const rewrite = async (text, bucket) => {
    if (typeof text !== "string" || !text.includes("data:image/")) return null;
    await resolveImages(text);
    const r = replaceInlineImages(text, urlByDataUrl);
    if (!r.replaced) return null;
    bucket.images += r.replaced;
    bucket.bytesBefore += text.length;
    bucket.bytesSaved += r.removedBytes;
    return r.text;
  };

  // 1) 양식 템플릿
  const forms = db.collection("altforms");
  const rowFieldsByForm = new Map();
  const formIdsByKey = new Map();
  for await (const form of forms.find({}, { projection: { fields: 1 } })) {
    report.forms.scanned += 1;
    const fields = form.fields || [];
    const rowFieldIds = fields.filter((f) => ROW_FIELD_TYPES.has(f.type)).map((f) => f._id);
    if (rowFieldIds.length) {
      rowFieldsByForm.set(String(form._id), rowFieldIds);
      formIdsByKey.set(String(form._id), form._id);
    }

    const set = {};
    const filter = { _id: form._id };
    for (let i = 0; i < fields.length; i += 1) {
      const f = fields[i];
      if (!FORM_FIELD_TYPES.has(f.type)) continue;
      const next = await rewrite(f.content, report.forms);
      if (next == null) continue;
      set[`fields.${i}.content`] = next;
      filter[`fields.${i}._id`] = f._id;
      filter[`fields.${i}.content`] = f.content;
    }
    if (!Object.keys(set).length) continue;
    report.forms.updated += 1;
    if (!dryRun) await forms.updateOne(filter, { $set: set });
  }

  // 2) 응답 본문
  const rows = db.collection("altsheetrows");
  const formIds = [...formIdsByKey.values()];
  const cursor = rows.find(
    { form: { $in: formIds } },
    { projection: { form: 1, data: 1 } }
  );
  for await (const row of cursor) {
    report.rows.scanned += 1;
    const fieldIds = rowFieldsByForm.get(String(row.form)) || [];
    const set = {};
    const filter = { _id: row._id };
    for (const fid of fieldIds) {
      const value = row.data?.[fid];
      const next = await rewrite(value, report.rows);
      if (next == null) continue;
      set[`data.${fid}`] = next;
      filter[`data.${fid}`] = value;
    }
    if (!Object.keys(set).length) continue;
    report.rows.updated += 1;
    if (!dryRun) {
      const res = await rows.updateOne(filter, { $set: set });
      if (!res.matchedCount) {
        report.rows.updated -= 1;
        report.rows.skippedConcurrent += 1;
      }
    }
  }

  log(JSON.stringify(report, null, 2));
  return report;
};
