/**
 * 완전 삭제한 기록 양식의 학생 값이 몇 명에게 남아 있는지 센다. 읽기만 하고 아무것도 바꾸지 않는다.
 *
 *   node scripts/countLeftoverArchiveData.js                 # 모든 학원
 *   node scripts/countLeftoverArchiveData.js --academy=학원id # 한 학원만
 *
 * 예전 「완전 삭제」는 암호화된 기록에서 값을 지우지 못했다(services/archiveFormPurge.js 머리 주석).
 * 기록 양식에도 휴지통에도 없는 이름의 값을 남은 값으로 본다. 학교와 양식 이름, 학생 수만 출력하고 학생과 내용은 출력하지 않는다.
 */
const { default: mongoose } = await import("mongoose");
await import("../src/env.js");
if (!process.env.DB_URL || !process.env.ENCKEY_A || !process.env.SIGKEY_A) {
  console.error("DB_URL, ENCKEY_A, SIGKEY_A가 필요합니다.");
  process.exit(1);
}
// 모델을 불러올 때 서버처럼 모든 학원에 저절로 이어지지 않게 한다. 연결은 아래에서 읽기용으로만 만든다.
process.env.NODE_ENV = "test";
const { conn } = await import("../src/_database/mongodb/index.js");
const { Archive } = await import("../src/models/Archive.js");
const { countLeftoverLabels } = await import("../src/services/archiveFormPurge.js");

const only = process.argv.find((arg) => arg.startsWith("--academy="))?.split("=")[1];
// 색인·컬렉션도 만들지 않는다.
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
  conn[academyId] = connection;
  const schools = await connection.db
    .collection("schools")
    .find({}, { projection: { schoolName: 1, "formArchive.label": 1, "deletedFormArchive.label": 1 } })
    .toArray();
  for (const school of schools) {
    const counts = await countLeftoverLabels(Archive(academyId).find({ school: school._id }).cursor(), school);
    for (const [label, students] of counts) {
      total += 1;
      console.log(`${academyId} / ${school.schoolName} / ${label}: 학생 ${students}명`);
    }
  }
  delete conn[academyId];
  await connection.close();
}
console.log(total ? `남은 양식 ${total}개` : "남은 값이 없습니다.");
await root.close();
