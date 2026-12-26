/**
 * 학원 비밀값: DB에는 감싼 값, 읽은 문서(일반·lean)에는 평문. 예전 평문도 읽히고,
 * 키가 없으면 평문으로 두며, 다른 키로는 풀지 않는다. 메모리 Mongo로 실제 저장 경로를 본다.
 */
import crypto from "crypto";
import { academySchema } from "../../src/models/Academy.js";
import { isSealed, openSecret, sealSecret } from "../../src/utils/secretBox.js";
import { startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

const KEY = crypto.randomBytes(32).toString("base64");
let Academy;
let raw;
let n = 0;
const fresh = (extra = {}) => {
  n += 1;
  return { academyId: `sec${n}`, academyName: `비밀${n}`, dbName: `sec${n}-db`, ...extra };
};
const rawRow = (academyId) => raw.findOne({ academyId });

beforeAll(async () => {
  const connection = await startEvalMongo();
  Academy = connection.model("AcademySecretsTest", academySchema);
  raw = connection.db.collection(Academy.collection.collectionName);
});
afterAll(stopEvalMongo);
beforeEach(() => {
  process.env.ENCKEY_S = KEY;
});
afterEach(() => {
  delete process.env.ENCKEY_S;
});

describe("secretBox", () => {
  test("seals with a fresh iv and opens only with the same key", () => {
    const key = Buffer.from(KEY, "base64");
    const a = sealSecret("sk-test-1", key);
    const b = sealSecret("sk-test-1", key);
    expect(isSealed(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(a).not.toContain("sk-test-1");
    expect(openSecret(a, key)).toBe("sk-test-1");
    expect(sealSecret(a, key)).toBe(a);
    expect(openSecret(a, crypto.randomBytes(32))).toBe("");
    expect(openSecret(a, null)).toBe("");
    expect(openSecret(`${a.slice(0, -4)}AAAA`, key)).toBe("");
    expect(openSecret("plain", key)).toBe("plain");
    expect(sealSecret("plain", null)).toBe("plain");
    expect(sealSecret("", key)).toBe("");
  });
});

describe("Academy secrets in the database", () => {
  test("the image key is sealed like the text key and never read by default", async () => {
    const { academyId } = await Academy.create(fresh());
    await Academy.updateOne({ academyId }, { $set: { aiImageProvider: "gemini", aiImageApiKey: "g-image-1" } });
    expect(isSealed((await rawRow(academyId)).aiImageApiKey)).toBe(true);
    expect((await Academy.findOne({ academyId }).select("+aiImageApiKey").lean()).aiImageApiKey).toBe("g-image-1");
    expect((await Academy.findOne({ academyId }).lean()).aiImageApiKey).toBeUndefined();
  });

  test("create stores sealed values and every read gives plain text", async () => {
    const doc = await Academy.create(
      fresh({ aiApiKey: "sk-live-1", emailSmtp: { host: "smtp.example.com", user: "u", pass: "pw-1" } })
    );
    expect(doc.aiApiKey).toBe("sk-live-1");
    expect(doc.emailSmtp.pass).toBe("pw-1");
    const stored = await rawRow(doc.academyId);
    expect(isSealed(stored.aiApiKey)).toBe(true);
    expect(isSealed(stored.emailSmtp.pass)).toBe(true);
    expect(JSON.stringify(stored)).not.toMatch(/sk-live-1|pw-1/);

    const hydrated = await Academy.findOne({ academyId: doc.academyId }).select("+aiApiKey +emailSmtp");
    expect(hydrated.aiApiKey).toBe("sk-live-1");
    expect(hydrated.emailSmtp.pass).toBe("pw-1");
    expect(hydrated.isModified()).toBe(false);
    const lean = await Academy.findOne({ academyId: doc.academyId }).select("+aiApiKey +emailSmtp").lean();
    expect(lean.aiApiKey).toBe("sk-live-1");
    expect(lean.emailSmtp.pass).toBe("pw-1");
    const many = await Academy.find({ academyId: doc.academyId }, "+aiApiKey").lean();
    expect(many[0].aiApiKey).toBe("sk-live-1");
  });

  test("saving another field keeps the stored secret, and a new key is sealed", async () => {
    const doc = await Academy.create(fresh({ aiApiKey: "sk-a" }));
    const before = (await rawRow(doc.academyId)).aiApiKey;
    const row = await Academy.findOne({ academyId: doc.academyId }, "+aiApiKey");
    row.aiModel = "gpt-x";
    await row.save();
    expect((await rawRow(doc.academyId)).aiApiKey).toBe(before);
    expect(row.aiApiKey).toBe("sk-a");

    row.aiApiKey = "sk-b";
    await row.save();
    expect(row.aiApiKey).toBe("sk-b");
    const after = (await rawRow(doc.academyId)).aiApiKey;
    expect(isSealed(after)).toBe(true);
    expect(openSecret(after)).toBe("sk-b");
  });

  test("the SMTP form flow (read, replace the whole object, save) keeps the password sealed", async () => {
    const doc = await Academy.create(fresh({ emailSmtp: { host: "h", user: "u", pass: "pw-old" } }));
    const row = await Academy.findOne({ academyId: doc.academyId }).select("+emailSmtp");
    const existing = row.emailSmtp;
    row.emailSmtp = { host: "h2", port: 465, secure: true, user: existing.user, pass: existing.pass, from: "" };
    await row.save();
    const stored = await rawRow(doc.academyId);
    expect(stored.emailSmtp.host).toBe("h2");
    expect(openSecret(stored.emailSmtp.pass)).toBe("pw-old");
  });

  test("update queries seal the key", async () => {
    const doc = await Academy.create(fresh());
    await Academy.updateOne({ academyId: doc.academyId }, { $set: { aiApiKey: "sk-u" } });
    expect(openSecret((await rawRow(doc.academyId)).aiApiKey)).toBe("sk-u");
    const updated = await Academy.findOneAndUpdate(
      { academyId: doc.academyId },
      { $set: { "emailSmtp.pass": "pw-u", "emailSmtp.host": "h" } },
      { new: true }
    ).select("+aiApiKey +emailSmtp");
    expect(updated.aiApiKey).toBe("sk-u");
    expect(updated.emailSmtp.pass).toBe("pw-u");
    expect(isSealed((await rawRow(doc.academyId)).emailSmtp.pass)).toBe(true);
  });

  test("a failed save leaves plain values in memory", async () => {
    const first = await Academy.create(fresh());
    const dup = new Academy({ ...fresh(), academyId: first.academyId, aiApiKey: "sk-dup" });
    await Academy.init();
    await expect(dup.save()).rejects.toMatchObject({ code: 11000 });
    expect(dup.aiApiKey).toBe("sk-dup");
  });

  test("old plain values still read, and without a key values stay plain", async () => {
    const legacy = fresh();
    await raw.insertOne({ ...legacy, aiApiKey: "sk-legacy", emailSmtp: { pass: "pw-legacy" } });
    const lean = await Academy.findOne({ academyId: legacy.academyId }).select("+aiApiKey +emailSmtp").lean();
    expect(lean.aiApiKey).toBe("sk-legacy");
    expect(lean.emailSmtp.pass).toBe("pw-legacy");

    delete process.env.ENCKEY_S;
    const doc = await Academy.create(fresh({ aiApiKey: "sk-nokey" }));
    expect((await rawRow(doc.academyId)).aiApiKey).toBe("sk-nokey");
  });

  test("a sealed value read with another key is empty, not the cipher text", async () => {
    const doc = await Academy.create(fresh({ aiApiKey: "sk-c" }));
    process.env.ENCKEY_S = crypto.randomBytes(32).toString("base64");
    const lean = await Academy.findOne({ academyId: doc.academyId }, "+aiApiKey").lean();
    expect(lean.aiApiKey).toBe("");
  });
});

describe("migration plan", () => {
  test("seals only plain values and leaves sealed or empty ones", async () => {
    const { academySecretMigration } = await import("../../src/models/academySecrets.js");
    const key = Buffer.from(KEY, "base64");
    const plan = academySecretMigration({ aiApiKey: "sk-p", emailSmtp: { pass: "pw-p" } }, key);
    expect(openSecret(plan.aiApiKey, key)).toBe("sk-p");
    expect(openSecret(plan["emailSmtp.pass"], key)).toBe("pw-p");
    expect(academySecretMigration({ aiApiKey: plan.aiApiKey, emailSmtp: { pass: "" } }, key)).toBeNull();
    expect(academySecretMigration({}, key)).toBeNull();
    expect(academySecretMigration({ aiApiKey: "sk-p" }, null)).toBeNull();
  });
});
