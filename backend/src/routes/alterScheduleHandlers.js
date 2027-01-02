/**
 * Teacher routines for Alter agent mode.
 */

import { logger } from "../log/logger.js";
import { toPublicAlterError } from "../alter/core/errors.js";
import {
  MAX_EVENT_ROUTINES,
  MAX_ROUTINE_RUNS_PER_DAY,
  MAX_SCHEDULES_PER_USER,
  MAX_USER_EVENT_RUNS_PER_DAY,
} from "../alter/core/limits.js";
import {
  beginManualRun,
  confirmProposal,
  createScheduleForUser,
  deleteScheduleForUser,
  findOwnedSchedule,
  listSchedulesForUser,
  setScheduleEnabled,
  toPublicSchedule,
  updateScheduleForUser,
} from "../services/alterScheduleService.js";
import { executeClaimedSchedule } from "../services/alterScheduleRunner.js";
import { getTool } from "../alter/tools/registry.js";
import { findScheduleProposal, setScheduleProposalStatus } from "../services/alterConversations.js";

const sendError = (res, err) => {
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) logger.error(err.message);
  return res.status(pub.status).send({ code: pub.code, message: pub.message });
};

/** 화면에 줄 예약. 실행 기록의 도구는 id 대신 도구 이름(예: 할 일)으로 보이게 한다. */
const toolLabel = (name) => getTool(name)?.label || "";
const toView = (schedule) => toPublicSchedule(schedule, { toolLabel });

const seasonOf = (req) =>
  req.body?.season || req.body?.seasonId || req.query?.season;

export const list = async (req, res) => {
  try {
    const schedules = await listSchedulesForUser(
      req.user.academyId,
      req.user,
      seasonOf(req)
    );
    return res.status(200).send({
      schedules: schedules.map(toView),
      limits: {
        perUser: MAX_SCHEDULES_PER_USER,
        eventRoutines: MAX_EVENT_ROUTINES,
        routineRunsPerDay: MAX_ROUTINE_RUNS_PER_DAY,
        userEventRunsPerDay: MAX_USER_EVENT_RUNS_PER_DAY,
      },
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const create = async (req, res) => {
  try {
    const schedule = await createScheduleForUser(
      req.user.academyId,
      req.user,
      req.body || {},
      "settings"
    );
    return res.status(200).send({ schedule: toView(schedule) });
  } catch (err) {
    return sendError(res, err);
  }
};

export const update = async (req, res) => {
  try {
    const body = req.body || {};
    const schedule =
      body.title == null &&
      body.prompt == null &&
      body.schedule == null &&
      body.timezone == null &&
      typeof body.enabled === "boolean"
        ? await setScheduleEnabled(
            req.user.academyId,
            req.user,
            req.params.id,
            body.enabled
          )
        : await updateScheduleForUser(
            req.user.academyId,
            req.user,
            req.params.id,
            body
          );
    return res.status(200).send({ schedule: toView(schedule) });
  } catch (err) {
    return sendError(res, err);
  }
};

export const remove = async (req, res) => {
  try {
    const result = await deleteScheduleForUser(
      req.user.academyId,
      req.user,
      req.params.id
    );
    return res.status(200).send(result);
  } catch (err) {
    return sendError(res, err);
  }
};

/**
 * 예약 제안 저장. proposalId가 있으면 대화에 저장된 제안을 쓰고(본문의 proposal은 보지 않는다),
 * 저장 뒤 카드를 「저장함」으로 바꾼다. id가 없으면 예전처럼 본문의 proposal을 검증해 저장한다.
 */
export const confirm = async (req, res) => {
  try {
    const body = req.body || {};
    const proposalId = body.proposalId ? String(body.proposalId) : "";
    let proposal = body.proposal;
    // 판단기가 조회로 확인했다는 표시는 서버가 대화에 저장한 제안에서만 읽는다. 본문으로 온 제안의 표시는 믿지 않는다(#2749).
    let judgedReadOnly = false;
    if (proposalId) {
      const found = await findScheduleProposal({
        academyId: req.user.academyId,
        userId: req.user._id,
        proposalId,
      });
      if (found.proposal.status !== "pending") {
        return res.status(409).send({ code: "PROPOSAL_DONE", message: "이미 처리한 제안입니다." });
      }
      proposal = found.proposal;
      judgedReadOnly = proposal.readOnlyJudged === true;
    }
    const schedule = await confirmProposal(req.user.academyId, req.user, { ...body, proposal }, {}, { judgedReadOnly });
    if (proposalId) {
      await setScheduleProposalStatus({
        academyId: req.user.academyId,
        userId: req.user._id,
        proposalId,
        status: "saved",
      }).catch((err) => logger.warn(`schedule proposal status: ${err.message}`));
    }
    return res.status(200).send({ schedule: toView(schedule), saved: true });
  } catch (err) {
    return sendError(res, err);
  }
};

/** 예약 제안 카드를 「취소함」으로. 대기 중일 때만 바뀐다. */
export const dismissProposal = async (req, res) => {
  try {
    const changed = await setScheduleProposalStatus({
      academyId: req.user.academyId,
      userId: req.user._id,
      proposalId: req.params.proposalId,
      status: "dismissed",
    });
    return res.status(200).send({ dismissed: changed });
  } catch (err) {
    return sendError(res, err);
  }
};

export const runNow = async (req, res) => {
  try {
    const doc = await beginManualRun(
      req.user.academyId,
      req.user,
      req.params.id,
      seasonOf(req)
    );
    const preserveFutureSlot =
      doc.nextRunAt && new Date(doc.nextRunAt).getTime() > Date.now();
    await executeClaimedSchedule({
      academyId: req.user.academyId,
      doc,
      preserveFutureSlot,
    });
    const schedule = await findOwnedSchedule(
      req.user.academyId,
      req.user,
      req.params.id
    );
    return res.status(200).send({
      schedule: toView(schedule),
    });
  } catch (err) {
    return sendError(res, err);
  }
};
