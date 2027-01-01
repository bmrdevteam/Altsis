import { School } from "../models/index.js";
import { logger } from "../log/logger.js";
import { PERMISSION_DENIED } from "../messages/index.js";
import {
  decideParentApi,
  isParentAccount,
  parentCoursesOpen,
} from "../services/parentAccess.js";
import { carriesPeople, hideLoginIds, restoreLoginIds } from "../services/parentWire.js";
import { fail } from "../messages/sentences.js";

/**
 * 학부모가 속한 학교 모두에서 「수업 목록」이 열려 있는지.
 * 하나라도 닫혀 있으면 닫힌 것으로 본다(요청이 어느 학교 것인지 주소만으로는 알 수 없어 좁은 쪽을 택한다).
 */
const coursesOpenForUser = async (user) => {
  const schoolIds = (user.schools || []).map((item) => item.school).filter(Boolean);
  if (schoolIds.length === 0) return false;
  const schools = await School(user.academyId)
    .find({ _id: { $in: schoolIds } })
    .select("parentAccess")
    .lean();
  return schools.length > 0 && schools.every(parentCoursesOpen);
};

/** 보드·채팅 자료에서 남의 로그인 아이디를 가린다(services/parentWire.js). */
const veilLoginIds = async (req, res) => {
  if (!carriesPeople(req.path)) return;
  await restoreLoginIds(req.user.academyId, req.body);
  // 보드에서 사람을 뺄 때는 아이디가 주소에 실린다(DELETE /boards/:_id/members?userId)
  if (req.method === "DELETE" && typeof req.query.userId === "string") {
    const target = { user: req.query.userId, userId: req.query.userId };
    await restoreLoginIds(req.user.academyId, target);
    req.query.userId = target.userId;
  }
  const sendJson = res.json.bind(res); // res.send(객체)도 이 길로 나간다
  res.json = (body) => sendJson(body && typeof body === "object" ? hideLoginIds(body, req.user) : body);
};

/**
 * 학부모 전용 계정은 허용 목록의 API만 지난다(services/parentAccess.js). "/api"에 건다.
 * 로그인하지 않았거나 학부모 전용 계정이 아니면 그대로 지난다.
 */
export const parentGuard = async (req, res, next) => {
  try {
    if (!req.user || !isParentAccount(req.user)) return next();
    const args = { method: req.method, path: req.path, userId: req.user._id };
    let decision = decideParentApi(args);
    if (decision.pending === "courses") {
      decision = decideParentApi({ ...args, coursesOpen: await coursesOpenForUser(req.user) });
    }
    if (decision.ok) {
      await veilLoginIds(req, res);
      return next();
    }
    return res.status(403).send({ code: decision.code, message: PERMISSION_DENIED });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
