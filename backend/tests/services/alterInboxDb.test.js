/**
 * Alter 요청함 저장소: 한 요청은 한 에이전트만 가져가고, 가져간 토큰만 돌려줄 수 있으며, 같은 제출은 한 번만 받는다.
 * 검사에 여러 번 걸리면 실패로 끝나고, 임대가 끝나면 다시 대기로 돌아온다. 바뀔 때마다 version이 오른다.
 * 메모리 Mongo로 실제 저장 경로를 본다.
 */
import mongoose from "mongoose";
import { AlterInboxRequest, AlterInboxSetting } from "../../src/models/index.js";
import {
  cancelInboxRequest,
  createInboxRequest,
  inboxOpenFor,
  listInbox,
  releaseInboxRequest,
  submitInboxResult,
  takeInboxRequest,
} from "../../src/services/alterInbox.js";
import { buildInboxRequest, LEASE_MS, MAX_CHECK_FAILURES } from "../../src/alter/inbox/contract.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { newPageToken } from "../../src/services/alterInboxToken.js";
import { readRequestPage, submitRequestPage } from "../../src/services/alterInboxPage.js";

const academyId = EVAL_ACADEMY;
const season = String(new mongoose.Types.ObjectId());
const user = { _id: new mongoose.Types.ObjectId() };
const built = buildInboxRequest({ toolName: "write_document", args: { title: "가정통신문" }, request: "체험학습 안내문 써 줘" });
const make = () => createInboxRequest(academyId, { user, season, conversationId: "c1", built });
const placeOk = async () => ({ summary: "놓음", path: "/alter/open/c1", cardId: "" });

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  await AlterInboxRequest(academyId).deleteMany({});
  await AlterInboxSetting(academyId).deleteMany({});
});

describe("alter inbox", () => {
  test("opens only with the academy switches, the person's own setting, and never for students", async () => {
    const on = { alterInboxEnabled: true, alterMcpEnabled: true };
    expect(await inboxOpenFor(academyId, user, { academy: on, setting: { enabled: true } })).toBe(true);
    expect(await inboxOpenFor(academyId, user, { academy: { ...on, alterMcpEnabled: false }, setting: { enabled: true } })).toBe(false);
    expect(await inboxOpenFor(academyId, user, { academy: on, setting: { enabled: false } })).toBe(false);
    expect(await inboxOpenFor(academyId, user, { academy: on, setting: { enabled: true }, student: true })).toBe(false);
  });

  test("one agent takes a request; only that token returns it, once", async () => {
    const { doc, version } = await make();
    expect(version).toBe(1);
    const listed = await listInbox(academyId, user, { seasonId: season });
    expect(listed.requests.map((row) => row.status)).toEqual(["waiting"]);
    const taken = await takeInboxRequest(academyId, user, { requestId: doc.requestId, seasonId: season, tokenId: "t1", clientName: "피클" });
    expect(taken.request.brief).toContain("체험학습");
    await expect(takeInboxRequest(academyId, user, { requestId: doc.requestId, seasonId: season, tokenId: "t2" })).rejects.toMatchObject({ status: 409 });
    // 같은 토큰은 다시 가져가 시간을 늘린다.
    await takeInboxRequest(academyId, user, { requestId: doc.requestId, seasonId: season, tokenId: "t1" });
    await expect(
      submitInboxResult(academyId, user, { requestId: doc.requestId, seasonId: season, tokenId: "t2", idempotencyKey: "k" }, placeOk)
    ).rejects.toMatchObject({ status: 409 });
    const first = await submitInboxResult(academyId, user, { requestId: doc.requestId, seasonId: season, tokenId: "t1", idempotencyKey: "k1" }, placeOk);
    expect(first.path).toBe("/alter/open/c1");
    const again = await submitInboxResult(academyId, user, { requestId: doc.requestId, seasonId: season, tokenId: "t1", idempotencyKey: "k1" }, placeOk);
    expect(again.duplicate).toBe(true);
    await expect(
      submitInboxResult(academyId, user, { requestId: doc.requestId, seasonId: season, tokenId: "t1", idempotencyKey: "k2" }, placeOk)
    ).rejects.toMatchObject({ status: 409 });
    expect((await listInbox(academyId, user, { seasonId: season })).version).toBeGreaterThan(version);
  });

  test("a result that keeps failing the check ends the request", async () => {
    const { doc } = await make();
    await takeInboxRequest(academyId, user, { requestId: doc.requestId, seasonId: season, tokenId: "t1" });
    const bad = async () => ({ error: "결과 모양이 맞지 않습니다" });
    let out;
    for (let i = 0; i < MAX_CHECK_FAILURES; i += 1) {
      out = await submitInboxResult(academyId, user, { requestId: doc.requestId, seasonId: season, tokenId: "t1", idempotencyKey: `k${i}` }, bad);
    }
    expect(out).toMatchObject({ failed: true, triesLeft: 0 });
    expect((await AlterInboxRequest(academyId).findOne({ requestId: doc.requestId }).lean()).status).toBe("failed");
  });

  test("an expired lease goes back to waiting; release and cancel end the request", async () => {
    const { doc } = await make();
    await takeInboxRequest(academyId, user, { requestId: doc.requestId, seasonId: season, tokenId: "t1" });
    const later = new Date(Date.now() + LEASE_MS + 1000);
    const listed = await listInbox(academyId, user, { seasonId: season, now: later });
    expect(listed.requests[0].status).toBe("waiting");
    await releaseInboxRequest(academyId, user, { requestId: doc.requestId, seasonId: season, tokenId: "t2", reason: "자료 부족" });
    expect((await AlterInboxRequest(academyId).findOne({ requestId: doc.requestId }).lean()).reason).toContain("자료 부족");
    const second = await make();
    const cancelled = await cancelInboxRequest(academyId, user, second.doc.requestId);
    expect(cancelled.status).toBe("cancelled");
    await expect(takeInboxRequest(academyId, user, { requestId: second.doc.requestId, seasonId: season, tokenId: "t1" })).rejects.toMatchObject({ status: 409 });
  });

  test("another season's token cannot see or take the request", async () => {
    const { doc } = await make();
    const other = String(new mongoose.Types.ObjectId());
    expect((await listInbox(academyId, user, { seasonId: other })).requests).toEqual([]);
    await expect(takeInboxRequest(academyId, user, { requestId: doc.requestId, seasonId: other, tokenId: "t1" })).rejects.toMatchObject({ status: 404 });
  });
});

describe("request page", () => {
  const pageDeps = {
    inboxOpenFor: async () => true,
    findUser: async () => ({ _id: user._id }),
    resolveAccess: async () => ({ academy: {}, school: { _id: "s1" }, season: { _id: season }, registration: { role: "teacher" } }),
    placeInboxResult: async () => ({ summary: "놓음", path: "/alter/open/c1", cardId: "" }),
  };

  test("the page shows the masked request and takes one draft back", async () => {
    const page = newPageToken(academyId);
    const { doc } = await createInboxRequest(academyId, { user, season, conversationId: "c1", built, page: page.stored });
    const shown = await readRequestPage(page.token, pageDeps);
    expect(shown).toMatchObject({ kind: "document", status: "waiting", accepting: true, fields: ["title", "content"] });
    expect(shown.brief).toContain("체험학습");
    const bad = await submitRequestPage(page.token, { content: "" }, pageDeps);
    expect(bad.error).toContain("본문");
    const ok = await submitRequestPage(page.token, { title: "안내", content: "본문", from: "제미나이", idempotencyKey: "p1" }, pageDeps);
    expect(ok.summary).toBe("놓음");
    const stored = await AlterInboxRequest(academyId).findOne({ requestId: doc.requestId }).lean();
    expect(stored.status).toBe("returned");
    expect(stored.result.clientName).toBe("제미나이");
    expect((await submitRequestPage(page.token, { content: "본문", idempotencyKey: "p1" }, pageDeps)).duplicate).toBe(true);
    await expect(submitRequestPage(page.token, { content: "다시", idempotencyKey: "p2" }, pageDeps)).rejects.toMatchObject({ status: 409 });
    expect((await readRequestPage(page.token, pageDeps)).accepting).toBe(false);
  });

  test("a wrong or unknown address finds nothing", async () => {
    await expect(readRequestPage("altsis_irq_eval." + "0".repeat(64), pageDeps)).rejects.toMatchObject({ status: 404 });
    await expect(readRequestPage("nonsense", pageDeps)).rejects.toMatchObject({ status: 404 });
  });
});
