/**
 * 예약 제안 카드: 대화에 저장하고, 본인만 id로 찾으며, 대기 중일 때 한 번만 저장함·취소함으로 바뀐다.
 * 메모리 Mongo로 실제 저장 경로를 본다.
 */
import mongoose from "mongoose";
import { AlterConversation } from "../../src/models/AlterConversation.js";
import { AlterMessage } from "../../src/models/AlterMessage.js";
import { AlterSchedule } from "../../src/models/AlterSchedule.js";
import { createAgentTools } from "../../src/services/alterAgentTools.js";
import {
  findScheduleProposal,
  setScheduleProposalStatus,
} from "../../src/services/alterConversations.js";
import { normalizeScheduleProposal } from "../../src/services/scheduleProposalShape.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

const academyId = EVAL_ACADEMY;
const me = new mongoose.Types.ObjectId();
const other = new mongoose.Types.ObjectId();
const id = "a".repeat(32);

const proposal = {
  id,
  saved: false,
  action: "create",
  title: "아침 할 일",
  prompt: "오늘 할 일을 정리해 줘",
  timezone: "Asia/Seoul",
  schedule: { kind: "daily", time: "08:00", extra: "x" },
  claimToken: "never-stored",
};

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);

describe("schedule proposal normalizing", () => {
  test("keeps known fields only and needs an id and an action", () => {
    const row = normalizeScheduleProposal(proposal);
    expect(row).toMatchObject({ id, status: "pending", action: "create", title: "아침 할 일", trigger: "time" });
    expect(row.schedule).toEqual({ kind: "daily", time: "08:00" });
    expect(JSON.stringify(row)).not.toContain("never-stored");
    expect(normalizeScheduleProposal({ ...proposal, id: "short" })).toBeNull();
    expect(normalizeScheduleProposal({ ...proposal, action: "run" })).toBeNull();
    expect(normalizeScheduleProposal({ ...proposal, saved: true })).toBeNull();
    // 삭제 제안은 어느 예약인지 보이도록 제목만 더 남긴다(도구가 DB에서 읽어 넣는다).
    expect(
      normalizeScheduleProposal({ id, action: "delete", scheduleId: "s1", title: "x", prompt: "y" })
    ).toEqual({
      id,
      status: "pending",
      action: "delete",
      scheduleId: "s1",
      title: "x",
    });
    expect(normalizeScheduleProposal({ id, action: "delete", scheduleId: "s1" })).toEqual({
      id,
      status: "pending",
      action: "delete",
      scheduleId: "s1",
    });
  });
});

describe("delete proposal from the chat tool", () => {
  const season = new mongoose.Types.ObjectId();
  const row = (user, title) => ({
    user,
    userId: "t",
    season,
    title,
    prompt: "이번 주 할 일을 조회해서 정리해 줘",
    schedule: { kind: "daily", time: "08:00" },
    timezone: "Asia/Seoul",
  });
  const propose = (args) =>
    createAgentTools()
      .find((tool) => tool.name === "manage_schedule")
      .execute({ academyId, user: { _id: me } }, { action: "propose_delete", ...args });
  let mine;
  let theirs;

  beforeAll(async () => {
    mine = await AlterSchedule(academyId).create(row(me, "아침 할 일"));
    theirs = await AlterSchedule(academyId).create(row(other, "남의 예약"));
  });

  test("the card names the schedule, read from the database and not from the model", async () => {
    const out = await propose({ scheduleId: String(mine._id), title: "모델이 지어낸 제목" });
    expect(out.error).toBeUndefined();
    expect(out.proposal).toEqual({
      saved: false,
      action: "delete",
      scheduleId: String(mine._id),
      title: "아침 할 일",
    });
    expect(out.summary).toContain("아침 할 일");
  });

  test("no card for a schedule that is missing, malformed or someone else's", async () => {
    for (const scheduleId of [
      String(theirs._id),
      String(new mongoose.Types.ObjectId()),
      "zzz",
      "아침 할 일",
    ]) {
      const out = await propose({ scheduleId });
      expect([scheduleId, out.error]).toEqual([scheduleId, "NOT_FOUND"]);
      expect(out.proposal).toBeUndefined();
    }
    expect((await propose({})).proposal).toBeUndefined();
    expect(await AlterSchedule(academyId).countDocuments({})).toBe(2);
  });
});

describe("schedule proposal on a stored message", () => {
  beforeAll(async () => {
    const conversation = await AlterConversation(academyId).create({ user: me, season: new mongoose.Types.ObjectId() });
    await AlterMessage(academyId).create({
      conversation: conversation._id,
      role: "assistant",
      content: "예약을 제안합니다.",
      scheduleProposal: normalizeScheduleProposal(proposal),
    });
  });

  test("only the owner finds it", async () => {
    const found = await findScheduleProposal({ academyId, userId: me, proposalId: id });
    expect(found.proposal).toMatchObject({ action: "create", status: "pending" });
    await expect(findScheduleProposal({ academyId, userId: other, proposalId: id })).rejects.toMatchObject({ status: 404 });
    await expect(findScheduleProposal({ academyId, userId: me, proposalId: "b".repeat(32) })).rejects.toMatchObject({ status: 404 });
    await expect(findScheduleProposal({ academyId, userId: me, proposalId: { $ne: "" } })).rejects.toMatchObject({ status: 404 });
  });

  test("status changes once, from pending only, and survives a reload", async () => {
    await expect(setScheduleProposalStatus({ academyId, userId: other, proposalId: id, status: "saved" })).rejects.toMatchObject({ status: 404 });
    await expect(setScheduleProposalStatus({ academyId, userId: me, proposalId: id, status: "pending" })).rejects.toMatchObject({ status: 400 });
    expect(await setScheduleProposalStatus({ academyId, userId: me, proposalId: id, status: "saved" })).toBe(true);
    expect(await setScheduleProposalStatus({ academyId, userId: me, proposalId: id, status: "dismissed" })).toBe(false);
    const msg = await AlterMessage(academyId).findOne({ "scheduleProposal.id": id }).lean();
    expect(msg.scheduleProposal.status).toBe("saved");
  });
});
