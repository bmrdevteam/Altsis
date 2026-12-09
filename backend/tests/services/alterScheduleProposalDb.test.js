/**
 * 예약 제안 카드: 대화에 저장하고, 본인만 id로 찾으며, 대기 중일 때 한 번만 저장함·취소함으로 바뀐다.
 * 메모리 Mongo로 실제 저장 경로를 본다.
 */
import mongoose from "mongoose";
import { AlterConversation } from "../../src/models/AlterConversation.js";
import { AlterMessage } from "../../src/models/AlterMessage.js";
import {
  findScheduleProposal,
  normalizeScheduleProposal,
  setScheduleProposalStatus,
} from "../../src/services/alterConversations.js";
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
    expect(normalizeScheduleProposal({ id, action: "delete", scheduleId: "s1", title: "x" })).toEqual({
      id,
      status: "pending",
      action: "delete",
      scheduleId: "s1",
    });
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
