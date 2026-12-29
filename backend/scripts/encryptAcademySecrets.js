/**
 * 학원 비밀값(aiApiKey, aiImageApiKey, emailSmtp.pass) 중 아직 평문인 것을 ENCKEY_S로 감싼다.
 * 기본은 미리 보기만 한다. 실제로 바꾸려면 --apply.
 *
 *   node scripts/encryptAcademySecrets.js            # 몇 개를 바꿀지 본다
 *   node scripts/encryptAcademySecrets.js --apply    # 바꾼다
 *
 * 값은 출력하지 않는다. 같은 키로 다시 돌려도 이미 감싼 값은 그대로 둔다.
 * 먼저 DB를 백업하고, ENCKEY_S를 잃어버리면 감싼 값을 되돌릴 수 없다는 점을 확인한다.
 */
const { default: mongoose } = await import("mongoose");
await import("../src/env.js");
const { secretKey } = await import("../src/utils/secretBox.js");
const { academySecretMigration } = await import("../src/models/academySecrets.js");

const apply = process.argv.includes("--apply");
const key = secretKey();
if (!key) {
  console.error("ENCKEY_S(32바이트 Base64)가 없습니다. 감싸지 않고 끝냅니다.");
  process.exit(1);
}
if (!process.env.DB_URL) {
  console.error("DB_URL이 없습니다.");
  process.exit(1);
}

const connection = mongoose.createConnection(`${process.env.DB_URL.trim()}/root?retryWrites=true&w=majority`);
await connection.asPromise();
const academies = connection.db.collection("academies");
let changed = 0;
let total = 0;
for await (const row of academies.find({}, { projection: { academyId: 1, aiApiKey: 1, aiImageApiKey: 1, "emailSmtp.pass": 1 } })) {
  total += 1;
  const $set = academySecretMigration(row, key);
  if (!$set) continue;
  changed += 1;
  console.log(`${row.academyId}: ${Object.keys($set).join(", ")}${apply ? " 감쌈" : " 감쌀 예정"}`);
  if (apply) await academies.updateOne({ _id: row._id }, { $set });
}
console.log(`학원 ${total}곳 중 ${changed}곳${apply ? "을 감쌌습니다." : "을 감쌀 수 있습니다. 바꾸려면 --apply를 붙이세요."}`);
await connection.close();
