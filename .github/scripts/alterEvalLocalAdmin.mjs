/**
 * 측정 전용으로 잠깐 켠 DB에서 교사 한 명을 측정 관리자로 올린다(서버 측정은 관리자만 시작할 수 있다).
 * 이 컴퓨터의 DB에만 붙는다. 주소를 바꿀 수 없게 두어 운영 DB의 권한을 바꿀 길이 없다.
 */
import { createRequire } from "node:module";
import path from "node:path";

const mongoose = createRequire(path.resolve(process.env.BACKEND_DIR || "backend", "package.json"))("mongoose");
const port = Number(process.env.EVAL_DB_PORT) || 27017;
const db = await mongoose.createConnection(`mongodb://127.0.0.1:${port}/dayeval-db`).asPromise();
const { matchedCount } = await db.collection("users").updateOne({ userId: "dvkim" }, { $set: { auth: "admin" } });
await db.close();
if (!matchedCount) throw new Error("측정 계정을 찾지 못했어요(학교 자료를 먼저 만드세요).");
