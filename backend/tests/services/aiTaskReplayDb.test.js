/** AI 작업 요청의 별칭 표를 DB에 넣었다 꺼낸다. 메일 주소는 점(.)이 든 열쇠라 그대로 돌아오는지 본다. */
import mongoose from "mongoose";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { AlterMessage } from "../../src/models/index.js";
import { findTaskByCode } from "../../src/services/alterAiTask.js";
import { keepReplay } from "../../src/services/alterAiTaskKinds.js";

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);

test("점이 든 메일 주소도 별칭 표에 그대로 남는다", async () => {
  const conversation = new mongoose.Types.ObjectId();
  const { _id } = await AlterMessage(EVAL_ACADEMY).create({ conversation, role: "assistant", content: "요청", aiTask: { code: "K7Q2M" } });
  const aliases = { "camp.info@school.go.kr": "[이메일1]", 김철수: "학생1" };
  await keepReplay(EVAL_ACADEMY, _id, { aliases });
  expect((await findTaskByCode(EVAL_ACADEMY, conversation, "K7Q2M")).aiTaskReplay).toEqual({ aliases });
});
