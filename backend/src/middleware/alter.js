import { Academy } from "../models/index.js";
import { isAcademyAlterEnabled } from "../services/entitlement.js";
import { AI_ERRORS } from "../services/aiPromptPolicy.js";
import { __NOT_FOUND, PERMISSION_DENIED } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { isAlterLockedByExam } from "../services/examAlterLock.js";
import { logger } from "../log/logger.js";

/**
 * 아카데미 Alter(CTRL)가 꺼져 있으면 AI API를 막는다. 소유자 화면에서 끈 것이
 * 대화 목록, 도서관, 사용량 조회 같은 주변 요청에도 그대로 적용되게 한다.
 * 「Alter 끄기」를 켠 시험을 푸는 사람도 막는다(services/examAlterLock.js).
 * isLoggedIn 다음에 둔다. deps는 테스트에서만 넘긴다.
 */
export const createRequireAcademyAlter = (deps = {}) => {
  const findAcademy =
    deps.findAcademy || ((academyId) => Academy.findOne({ academyId }).lean());
  const examLock = deps.examLock || isAlterLockedByExam;
  return async (req, res, next) => {
    try {
      const academyId = req.user?.academyId;
      if (!academyId) return res.status(403).send({ message: PERMISSION_DENIED });
      const academy = await findAcademy(academyId);
      if (!academy) return res.status(404).send({ message: __NOT_FOUND("academy") });
      if (!isAcademyAlterEnabled(academy)) {
        return res.status(403).send({ message: AI_ERRORS.NOT_ENABLED });
      }
      if (await examLock(academyId, req.user._id)) return fail(res, 403, "examAlterLocked");
      return next();
    } catch (err) {
      logger.error(`requireAcademyAlter failed: ${err?.message || err}`);
      return res.status(500).send({ message: "서버 오류가 발생했습니다." });
    }
  };
};

export const requireAcademyAlter = createRequireAcademyAlter();
