/**
 * 예전 학기 AI 스위치를 학교 스위치로 옮긴다(services/schoolAi.js 머리 주석). 서버가 켜질 때 저절로 돌지 않는다.
 *
 *   node scripts/moveSeasonAiToSchool.js                 # 옮기면 바뀔 값만 출력
 *   node scripts/moveSeasonAiToSchool.js --academy=학원id # 한 학원만
 *   node scripts/moveSeasonAiToSchool.js --apply          # 저장
 *
 * 이미 학교 단위로 정한 학교(aiBySchool)는 건드리지 않는다. 옮긴 뒤의 켜짐은 옮기기 전과 같다.
 * 학기 값은 지우지 않는다. 다만 꺼진 학교에는 aiEnabled=false가 저장되므로, 같은 DB를 쓰는 옛 서버에서는
 * 학기를 켜는 것만으로 AI가 켜지지 않는다. 모든 서버가 새 코드로 바뀐 뒤에 저장하는 것이 안전하다.
 */
const { default: mongoose } = await import("mongoose");
await import("../src/env.js");
if (!process.env.DB_URL || !process.env.ENCKEY_A || !process.env.SIGKEY_A) {
  console.error("DB_URL, ENCKEY_A, SIGKEY_A가 필요합니다.");
  process.exit(1);
}
// 모델을 불러올 때 서버처럼 모든 학원에 저절로 이어지지 않게 한다.
process.env.NODE_ENV = "test";
const { schoolAiSwitch, schoolsAiOn } = await import("../src/services/schoolAi.js");

const only = process.argv.find((arg) => arg.startsWith("--academy="))?.split("=")[1];
const apply = process.argv.includes("--apply");
const connect = (dbName) =>
  mongoose
    .createConnection(`${process.env.DB_URL.trim()}/${dbName}?w=majority`, { autoIndex: false, autoCreate: false })
    .asPromise();

const root = await connect("root");
const academies = await root.db
  .collection("academies")
  .find({ academyId: only ?? { $ne: "root" } }, { projection: { academyId: 1, dbName: 1 } })
  .toArray();

const tally = { on: 0, off: 0 };
for (const { academyId, dbName } of academies) {
  const connection = await connect(dbName);
  const schools = connection.db.collection("schools");
  const seasons = connection.db.collection("seasons");
  const waiting = await schools
    .find({ aiBySchool: { $ne: true } }, { projection: { schoolName: 1, aiEnabled: 1 } })
    .toArray();
  const read = await seasons
    .find(
      { school: { $in: waiting.map((school) => school._id) } },
      { projection: { school: 1, isActivated: 1, "period.start": 1, createdAt: 1, "aiSettings.enabled": 1 } }
    )
    .toArray();
  const on = await schoolsAiOn(academyId, waiting, { listSeasons: async () => read });
  for (const school of waiting) {
    const enabled = on.get(String(school._id));
    const active = read.filter((season) => String(season.school) === String(school._id) && season.isActivated === true);
    const mixed = enabled && active.some((season) => season.aiSettings?.enabled !== true);
    tally[enabled ? "on" : "off"] += 1;
    console.log(
      `${academyId} / ${school.schoolName}: ${enabled ? "켜짐" : "꺼짐"}${mixed ? " (활성 학기 일부는 꺼져 있었음)" : ""}`
    );
    // 읽은 뒤 화면에서 먼저 정한 학교는 덮어쓰지 않는다.
    if (apply) await schools.updateOne({ _id: school._id, aiBySchool: { $ne: true } }, { $set: schoolAiSwitch(enabled) });
  }
  await connection.close();
}
console.log(`켜짐 ${tally.on}곳, 꺼짐 ${tally.off}곳${apply ? " 저장함" : " (저장하지 않음. 저장하려면 --apply)"}`);
await root.close();
