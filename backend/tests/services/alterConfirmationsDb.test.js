/** 관리자가 읽는 확인 요청 기록: 사용자가 누른 취소와 Alter가 스스로 닫은 카드를 가른다. 메모리 Mongo로 본다. */
jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());

import mongoose from "mongoose";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { AlterConfirmation } from "../../src/models/AlterConfirmation.js";
import { confirmationMongoPort, viewAlterConfirmations } from "../../src/services/alterConfirmations.js";

const user = String(new mongoose.Types.ObjectId());
const later = () => new Date(Date.now() + 60_000);
const card = (id) => ({ id, actorId: user, skillId: "write_post", stage: "propose", expiresAt: later().toISOString(), consumed: false, status: "pending" });

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);

test("버린 카드는 빼고, 고친 카드로 바뀐 것은 취소와 따로 센다", async () => {
  for (const id of ["pressed", "dropped", "revised", "open"]) await confirmationMongoPort.save(EVAL_ACADEMY, card(id));
  const close = (id, closedBy) => confirmationMongoPort.spend(EVAL_ACADEMY, { ...card(id), status: "cancelled", ...(closedBy ? { closedBy } : {}) });
  expect(await Promise.all([close("pressed"), close("dropped", "dropped"), close("revised", "revised")])).toEqual([true, true, true]);
  const view = await viewAlterConfirmations({ academyId: EVAL_ACADEMY, from: new Date(Date.now() - 60_000), to: later() });
  expect(view.all.map((one) => one.state).sort()).toEqual(["cancelled", "pending", "revised"]);
  expect(view.pendingTotal).toBe(1);
  await AlterConfirmation(EVAL_ACADEMY).deleteMany({});
});
