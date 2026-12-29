/** 백업 파일의 종류를 스키마로 알아본다(화면에서 고른 종류와 다른 파일을 넣지 않게). DB는 쓰지 않는다. */
import mongoose from "mongoose";
import { conn } from "../../src/_database/mongodb/index.js";
import { BACKUP_KINDS, academyModel } from "../../src/services/academyModels.js";
import { looksLikeBackupOf } from "../../src/services/academyRestore.js";

const ACADEMY = "restore-kind";
beforeAll(() => {
  conn[ACADEMY] = mongoose.createConnection();
});
afterAll(() => {
  delete conn[ACADEMY];
});

/** 그 종류의 스키마에 있는 칸을 모두 가진 문서 */
const fullRow = (kind) => Object.fromEntries(Object.keys(academyModel(kind, ACADEMY).schema.paths).map((path) => [path.split(".")[0], 1]));

test.each(BACKUP_KINDS)("%s: 제 종류로는 받고, 다른 종류로는 받지 않는다", (kind) => {
  const rows = [fullRow(kind)];
  expect(BACKUP_KINDS.filter((title) => looksLikeBackupOf(title, ACADEMY, rows))).toEqual([kind]);
});

test("칸이 적은 문서와 지금은 없는 옛 칸이 든 문서도 제 종류로 받는다", () => {
  expect(looksLikeBackupOf("users", ACADEMY, [{ _id: "1", userId: "user01", userName: "가" }])).toBe(true);
  expect(looksLikeBackupOf("users", ACADEMY, [{ ...fullRow("users"), removedLongAgo: 1 }])).toBe(true);
});
