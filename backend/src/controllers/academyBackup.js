/**
 * AcademyAPI: 학원 백업과 복구. 자료 파일의 진행과 복구는 controllers/academyFileBackup.js에 있다.
 */
import _ from "lodash";
import { fileBucket, fileS3 } from "../_s3/fileBucket.js";
import { logger } from "../log/logger.js";
import { FIELD_INVALID, FIELD_REQUIRED, PERMISSION_DENIED } from "../messages/index.js";
import { bodyOf, fail } from "../messages/sentences.js";
import { academyModel } from "../services/academyModels.js";
import { restoreModel } from "../services/academyRestore.js";
import { loadSchoolTimeZone } from "../services/academyTimeZone.js";
import { removeDriveBackup, startDriveBackup } from "../services/drive/backup.js";
import { DriveError } from "../services/drive/limits.js";
import { canManageAcademy } from "../utils/academyScope.js";
import { backupStamp } from "../utils/zonedStamp.js";

/**
 * @memberof APIs.AcademyAPI
 * @typedef TModel
 * @prop {string} title - ex) "users", "schools", etc.
 */

/**
 * @memberof APIs.AcademyAPI
 * @function CAcademyBackup API
 * @description 아카데미 백업 생성 API; 특정 모델의 아카데미 도큐먼트를 전체 조회하여 s3에 업로드한다
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"POST"} req.method
 * @param {"/academies/:academyId/backup"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner" || "admin"
 *
 * @param {Object} req.body
 * @param {TModel[]} req.body.models
 *
 * @param {Object} res
 * @param {string[]} res.logs
 * @param {string} [res.drive] - 「drive」(자료 파일)를 골랐을 때만. "started"면 뒤에서 복사하고(진행: GET /academies/:academyId/backup/files), 아니면 오류 코드
 *
 */
export const createBackup = async (req, res) => {
  try {
    if (!canManageAcademy(req.user, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    if (!("models" in req.body)) {
      return res.status(400).send({ message: FIELD_REQUIRED("models") });
    }
    for (let model of req.body.models) {
      if (!("title" in model)) {
        return res.status(400).send({ message: FIELD_REQUIRED("title") });
      }
    }
    const logs = [];
    const title = backupStamp(Date.now(), await loadSchoolTimeZone(req.params.academyId));
    logs.push(`┌ [Backup] ${req.params.academyId}/backup/${title}`);
    logs.push(`├ requested by ${req.user.userId}(${req.params.academyId})`);

    const startTime = new Date().getTime();
    for (let model of req.body.models) {
      try {
        logs.push(`│┌ backup ${model.title}...`);
        const subStartTime = new Date().getTime();

        const cursor = academyModel(model.title, req.params.academyId)
          ?.find()
          .batchSize(1000)
          .cursor();
        if (!cursor) continue;

        const docs = [];
        let idx = 1;
        let subIdx = 1;
        for await (const doc of cursor) {
          docs.push(JSON.stringify(doc, null, "\t"));
          if (subIdx === 1000) {
            logs.push(`│├ reading ${model.title}... ${idx}`);
            subIdx = 0;
          }
          idx += 1;
          subIdx += 1;
        }
        if (subIdx > 0) {
          logs.push(`│├ reading ${model.title}... ${idx - 1}`);
        }

        logs.push(`│├ writing ${model.title}...`);
        const data = "[" + _.join(docs, ",\n") + "]";
        await fileS3
          .upload({
            Bucket: fileBucket,
            Key: `${req.params.academyId}/backup/${title}/${model.title}.json`,
            Body: data,
            ContentType: "application/json",
          })
          .promise();

        const subEndTime = new Date().getTime();
        logs.push(
          `│└ backup ${model.title} is done(${subEndTime - subStartTime}ms)`
        );
      } catch (err) {
        logs.push(`│└ backup ${model.title} is failed: ${err.message}`);
      }
    }
    const endTime = new Date().getTime();
    logs.push(
      `└ [Backup] ${req.params.academyId}/backup/${title} is done(${
        endTime - startTime
      }ms)`
    );

    await fileS3
      .upload({
        Bucket: fileBucket,
        Key: `${req.params.academyId}/backup/${title}/log.txt`,
        Body: _.join(logs, `\n`),
        ContentType: "application/json",
      })
      .promise();

    if (!req.body.models.some((model) => model.title === "drive")) return res.status(200).send({ logs });
    // 위에서 고른 데이터는 이미 백업했다. 자료를 시작하지 못한 것은 오류 코드로 알린다.
    const drive = await startDriveBackup(req.params.academyId, title).then(
      () => "started",
      (err) => {
        if (err instanceof DriveError) return err.code;
        throw err;
      }
    );
    return res.status(200).send({ logs, drive });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function URestoreAcademy API
 * @description 아카데미 복구 API; 특정 모델의 아카데미 도큐먼트를 모두 교체한다.
 * 파일 전체를 확인한 뒤에만 교체하므로 실패하면 기존 데이터가 남는다. 소유자 계정과 비밀번호는 지금 것을 지킨다(services/academyRestore.js)
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/academies/:academyId/restore"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner" || "admin"
 *
 * @param {Object} req.body
 * @param {string} req.body.model - ex) "users", "schools", ...
 * @param {Object[]} req.body.documents
 *
 * @param {Object} res
 * @param {number} res.withoutPassword - 비밀번호 없이 되살아난 계정 수(복구 전에는 없던 계정)
 *
 */
export const restoreBackup = async (req, res) => {
  try {
    if (!canManageAcademy(req.user, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    for (let field of ["model", "documents"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }
    if (!Array.isArray(req.body.documents)) {
      return res.status(400).send({ message: FIELD_INVALID("documents") });
    }

    if (!academyModel(req.body.model, req.params.academyId)) {
      return res.status(400).send({ message: FIELD_INVALID("model") });
    }

    const { withoutPassword } = await restoreModel(req.body.model, req.params.academyId, req.body.documents);
    return res.status(200).send({ withoutPassword });
  } catch (err) {
    if (err.status === 400) return res.status(400).send(bodyOf(err));
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @typedef TBackup
 * @prop {string} backupTitle - ex) 20231232-12303
 * @prop {string} key - ex) "{{bucket}}/{{academyId}}/backup/{{backupTitle}}"
 *
 */

/**
 * @memberof APIs.AcademyAPI
 * @typedef TBackupData
 * @prop {string} title - ex) users.json
 * @prop {string} key - ex) "{{bucket}}/{{academyId}}/backup/{{backupTitle}}/{{title}}"
 * @prop {number} size
 * @prop {Date} lastModified
 */

/**
 * @memberof APIs.AcademyAPI
 * @function RAcademyBackupList API
 * @description 아카데미 백업 목록 조회 API; s3에 업로드된 백업 목록을 조회한다
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/academies/:academyId/backup"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner" || "admin"
 *
 * @param {Object} res
 * @param {TBackup[]} res.backupList
 */

/**
 * @memberof APIs.AcademyAPI
 * @function RAcademyBackup API
 * @description 아카데미 백업 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/academies/:academyId/backup"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.query
 * @param {string} req.query.title - backup title ex) "202312-232"
 *
 * @param {Object} req.user - "owner" || "admin"
 *
 * @param {Object} res
 * @param {TBackupData[]} res.backup
 *
 */
export const findBackup = async (req, res) => {
  try {
    if (!canManageAcademy(req.user, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    /* RAcademyBackupList */
    if (!("title" in req.query)) {
      const backupList = [];

      const data = [];
      let token = undefined;
      do {
        const _data = await fileS3
          .listObjectsV2({
            Bucket: fileBucket,
            Prefix: `${req.params.academyId}/backup/`,
            ContinuationToken: token,
            Delimiter: "/",
          })
          .promise();
        data.push(..._data.CommonPrefixes);
        token = _data.NextContinuationToken;
      } while (token);

      for (let content of data) {
        backupList.push({
          title: content.Prefix.split("/")[2],
          key: content.Prefix,
        });
      }
      return res.status(200).send({ backupList });
    }

    /* RAcademyBackup */
    const backup = [];

    const data = await fileS3
      .listObjectsV2({
        Bucket: fileBucket,
        Prefix: `${req.params.academyId}/backup/${req.query.title}/`,
      })
      .promise();

    for (let content of data?.Contents) {
      const keys = content.Key.split("/");
      if (keys.length === 4 && keys[3] !== "") {
        backup.push({
          title: keys[3],
          size: content.Size,
          key: content.Key,
          lastModified: content.LastModified,
        });
      }
    }
    return res.status(200).send({ backup });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function DAcademyBackup API
 * @description 아카데미 백업 삭제 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"DELETE"} req.method
 * @param {"/academies/:academyId/backup"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.query
 * @param {string} req.query.title - backup title ex) "202312-232"
 *
 * @param {Object} req.user - "owner" || "admin"
 *
 * @param {Object} res
 *
 */
export const removeBackup = async (req, res) => {
  try {
    if (!canManageAcademy(req.user, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    if (!("title" in req.query)) {
      return res.status(400).send({ message: FIELD_REQUIRED("title") });
    }

    await removeDriveBackup(req.params.academyId, String(req.query.title));
    const data = await fileS3
      .listObjectsV2({
        Bucket: fileBucket,
        Prefix: `${req.params.academyId}/backup/${req.query.title}/`,
      })
      .promise();

    const keys = data.Contents.map((content) => {
      return { Key: content.Key };
    });
    await fileS3
      .deleteObjects({
        Bucket: fileBucket,
        Delete: { Objects: keys },
      })
      .promise();

    return res.status(200).send({});
  } catch (err) {
    if (err instanceof DriveError) return res.status(err.status).send({ message: err.code });
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
