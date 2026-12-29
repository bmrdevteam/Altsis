/**
 * 웹앱에서 지웠거나 저장이 끝나지 않아 저장소에만 남은 파일을 센다. 읽기만 하고 아무것도 지우지 않는다.
 *
 *   node scripts/countLeftoverAppFiles.js                 # 모든 학원
 *   node scripts/countLeftoverAppFiles.js --academy=학원id # 한 학원만
 *
 * 저장소의 {학원}/apps/ 아래 파일 가운데 쓰고 있는(isActive) AltAppAsset이 없는 것을 남은 파일로 본다.
 * 방금 올리는 중인 파일을 세지 않게 한 시간이 지난 것만 본다. 학원, 파일 수, 크기만 출력한다.
 */
const { default: mongoose } = await import("mongoose");
await import("../src/env.js");
if (!process.env.DB_URL || !process.env.s3_bucket2) {
  console.error("DB_URL과 파일 저장소(s3_*2) 설정이 필요합니다.");
  process.exit(1);
}
const { listLeftoverAppFiles } = await import("../src/services/altAppLeftovers.js");

const only = process.argv.find((arg) => arg.startsWith("--academy="))?.split("=")[1];
const connect = (dbName) =>
  mongoose
    .createConnection(`${process.env.DB_URL.trim()}/${dbName}?w=majority`, { autoIndex: false, autoCreate: false })
    .asPromise();

const root = await connect("root");
const academies = await root.db
  .collection("academies")
  .find({ academyId: only ?? { $ne: "root" } }, { projection: { academyId: 1, dbName: 1 } })
  .toArray();

let total = 0;
for (const { academyId, dbName } of academies) {
  const connection = await connect(dbName);
  const active = await connection.db.collection("altappassets").distinct("key", { isActive: true });
  const files = await listLeftoverAppFiles(academyId, new Set(active));
  if (files.length) {
    const megabytes = files.reduce((sum, file) => sum + file.size, 0) / 1024 / 1024;
    console.log(`${academyId}: ${files.length}개, ${megabytes.toFixed(1)}MB`);
  }
  total += files.length;
  await connection.close();
}
console.log(total ? `남은 파일 ${total}개` : "남은 파일이 없습니다.");
await root.close();
