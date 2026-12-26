/**
 * 「고급 모델」을 고른 턴은 무슨 일을 시켜도 처음부터 끝까지 고급 모델이 처리하고, 쓴 만큼 그 사람의 Alt에 쌓인다.
 * 작업·역할마다 다르게 막던 것을 없앤 까닭: 고급 모델을 골랐는데 웹앱·일반 질문은 기본 모델이 처리해 Alt가 그대로였다(2026-12-26 사용자).
 */
jest.mock("../../src/models/Academy.js", () => ({ Academy: { findOne: jest.fn() } }));
jest.mock("../../src/services/platformSettings.js", () => ({ getPlatformSettings: async () => null }));
jest.mock("../../src/services/aiProvider.js", () => ({ ...jest.requireActual("../../src/services/aiProvider.js"), generateText: jest.fn() }));
jest.mock("../../src/_s3/fileBucket.js", () => ({ fileS3: {}, fileBucket: "test-bucket" }));
jest.mock("../../src/services/notifications.js", () => ({}));

import mongoose from "mongoose";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { runAlterAgent } from "../../src/alter/agent/runAlterAgent.js";
import { Academy } from "../../src/models/Academy.js";
import { AIUsageLog } from "../../src/models/AIUsageLog.js";
import { loadAcademyForAi } from "../../src/services/aiCredentials.js";
import { withPickedQuality } from "../../src/services/aiModelTier.js";
import { generateText } from "../../src/services/aiProvider.js";
import { getMyAiUsage } from "../../src/services/aiUsageQuota.js";
import { prepareAlterAgentCall } from "../../src/services/alterAgent.js";

const ACADEMY = { academyId: EVAL_ACADEMY, aiProvider: "anthropic", aiModel: "claude-haiku-5-5", aiApiKey: "k", aiKeySource: "academy", plans: { ctrl: { enabled: true } } };
const oid = () => new mongoose.Types.ObjectId();
const PAGE = "<!DOCTYPE html><html><body><h1>퀴즈</h1><button>시작</button></body></html>";
const WORK = {
  문서: ["가정통신문 문서 써줘", { name: "write_document", arguments: { title: "가정통신문", content: "체험학습을 안내합니다." } }],
  웹앱: ["퀴즈 웹앱 만들어줘", { name: "make_web_app", arguments: { title: "퀴즈", html: PAGE } }],
  질문: ["안녕하세요", null],
};

beforeAll(startEvalMongo, 60000);
afterAll(stopEvalMongo);
beforeEach(() => {
  Academy.findOne.mockImplementation(() => Object.assign(Promise.resolve({ ...ACADEMY }), { select: () => ({ lean: async () => ACADEMY }) }));
});

const turn = async (kind, quality, role = "teacher") => {
  const [message, call] = WORK[kind];
  const user = { _id: oid(), userId: "u", userName: "김하늘", auth: "member" };
  const models = [];
  generateText.mockImplementation(async ({ model, tools }) => {
    models.push(model);
    const give = call && models.length === 1 && tools?.some((tool) => tool.name === call.name);
    return { text: give ? "" : "안녕하세요. 무엇을 도와드릴까요?", toolCalls: give ? [{ id: "c1", ...call }] : [], tokenUsage: { promptTokens: 9000, candidatesTokens: 1000, totalTokens: 10000 } };
  });
  await withPickedQuality(quality, async () =>
    runAlterAgent(prepareAlterAgentCall({
      academyId: EVAL_ACADEMY, user, academy: await loadAcademyForAi(EVAL_ACADEMY), season: { _id: oid() }, school: { _id: oid(), schoolName: "햇살" },
      registration: { role }, context: {}, message, history: [], guidelines: "",
    }))
  );
  for (let i = 0; i < 40 && !(await AIUsageLog(EVAL_ACADEMY).countDocuments({ user: user._id })); i += 1) await new Promise((done) => setTimeout(done, 50));
  return { models, alts: (await getMyAiUsage(EVAL_ACADEMY, user, ACADEMY)).usedAlts };
};

test.each([["문서", "teacher"], ["웹앱", "teacher"], ["질문", "teacher"], ["질문", "student"]])("%s(%s): 고급 모델을 고르면 모든 호출이 고급 모델이고 40배로 쌓인다", async (kind, role) => {
  const base = await turn(kind, "base", role);
  expect(new Set(base.models)).toEqual(new Set(["claude-haiku-5-5"]));
  expect(base.alts).toBe(base.models.length);
  const upper = await turn(kind, "upper", role);
  expect(new Set(upper.models)).toEqual(new Set(["claude-sonnet-5-6"]));
  expect(upper.alts).toBe(upper.models.length * 40);
});
