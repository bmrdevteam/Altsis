/**
 * AcademyAPI: 자료 파일 백업의 진행과 되살리기. 만들기와 지우기는 학원 백업(controllers/academyBackup.js)이 함께 한다.
 */
import { logger } from "../log/logger.js";
import { PERMISSION_DENIED } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { viewDriveBackup } from "../services/drive/backup.js";
import { startDriveRestore } from "../services/drive/backupRestore.js";
import { DriveError } from "../services/drive/limits.js";
import { canManageAcademy } from "../utils/academyScope.js";

const answer = (work) => async (req, res) => {
  try {
    if (!canManageAcademy(req.user, req.params.academyId)) return res.status(403).send({ message: PERMISSION_DENIED });
    return res.status(200).send(await work(req.params.academyId, req));
  } catch (err) {
    if (err instanceof DriveError) return res.status(err.status).send({ message: err.code });
    logger.error(`academy file backup ${req.method}: ${err.message}`);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function RAcademyFileBackup API
 * @description GET /academies/:academyId/backup/files?title= — 마지막 자료 백업·되살리기의 상태(job)와, 그 백업에 든 파일 수와 크기(backup). 없으면 null
 */
export const findStatus = answer((academyId, req) => viewDriveBackup(academyId, String(req.query.title ?? "")));

/**
 * @memberof APIs.AcademyAPI
 * @function URestoreAcademyFiles API
 * @description POST /academies/:academyId/backup/files/restore { title } — 사라진 자료만 되살리기 시작한다. 뒤에서 돈다
 */
export const restore = answer(async (academyId, req) => {
  const title = String(req.body?.title ?? "");
  await startDriveRestore(academyId, title);
  logger.info(`drive restore started by ${req.user.userId} (${academyId} ${title})`);
  return {};
});
