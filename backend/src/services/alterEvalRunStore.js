/** 서버 측정 회차(serverLiveRun.js)의 저장소. 학원 DB의 AlterEvalRun에 둔다. 돌려주는 값은 평범한 객체다. */
import mongoose from "mongoose";
import { AlterEvalRun } from "../models/AlterEvalRun.js";

const validId = (id) => mongoose.Types.ObjectId.isValid(String(id || ""));

export const alterEvalRunStore = {
  create: async (academyId, doc) => (await AlterEvalRun(academyId).create(doc)).toObject(),
  update: async (academyId, id, { set = {}, push = null } = {}) => {
    const change = { $set: set };
    if (push) change.$push = push;
    await AlterEvalRun(academyId).updateOne({ _id: id }, change);
  },
  get: async (academyId, id) => (validId(id) ? AlterEvalRun(academyId).findById(id).lean() : null),
  lastFinished: (academyId, set) =>
    AlterEvalRun(academyId).findOne({ set, status: "done" }).sort({ finishedAt: -1 }).lean(),
  countSince: (academyId, since) =>
    AlterEvalRun(academyId).countDocuments({ createdAt: { $gte: since } }),
  /** 최근 회차 요약 목록(측정 화면·Actions가 마지막 회차를 찾을 때). 답 원문은 싣지 않는다. */
  recent: (academyId, limit = 10) =>
    AlterEvalRun(academyId)
      .find({}, { "results.turns": 0 })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean(),
};
