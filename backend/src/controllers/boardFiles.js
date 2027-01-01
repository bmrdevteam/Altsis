/**
 * 보드 파일(#2822): 보드를 파일로 내려받기, 파일을 올려 새 보드 만들기.
 * 파일은 템플릿 파일 형식(#2804, services/templateConverter/templateFile.js)이고 본문은 보드 템플릿의 본문과 같다 —
 * 사람(멤버·작성 권한자·만든 사람), 응답, 댓글, 파일 키는 실리지 않는다. 올린 파일은 변환기의 받기 검사를 거친다.
 * @namespace APIs.BoardAPI
 */
import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { FIELD_INVALID, FIELD_REQUIRED, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { School } from "../models/index.js";
import { BOARD, TEMPLATE_FORMAT_VERSION } from "../constants/templates.js";
import { requestTimeZone } from "../services/academyTimeZone.js";
import { boardCreationAccess, boardPayloadOf, loadBoardContent, receiveBoard } from "../services/boardTransfer.js";
import { localeOfUser } from "../services/creatorLocale.js";
import { exportTemplateFile, readTemplateFile } from "../services/templateConverter/templateFile.js";
import { TEMPLATE_PAYLOAD_MAX_BYTES } from "../services/templates.js";
import { sendRefusal } from "./templates.js";

const isId = (value) => typeof value === "string" && mongoose.isValidObjectId(value);
const send = (res, status, message) => res.status(status).send({ message });

/**
 * @memberof APIs.BoardAPI
 * @function CBoardFile API
 * @description 보드를 파일(JSON)로 준다. 보드를 관리할 수 있는 사람만 받는다.
 * 담을 활동(없으면 모두)과 문서(없으면 담지 않는다)를 고른다 — 「템플릿으로 저장」과 같은 방식이다.
 * 고르는 값이 길 수 있어 POST로 받는다. 아무것도 쓰지 않는다.
 *
 * @param {"POST"} req.method
 * @param {"/boards/:_id/file"} req.url
 * @param {string[]} [req.body.activities] - 담을 활동의 _id들
 * @param {string[]} [req.body.posts] - 담을 문서의 _id들
 * @param {Object} res.file - { format: "altsis-template", kind: "board", locale, version, title, description, payload }
 */
export const download = async (req, res) => {
  try {
    if (!isId(req.params._id)) return send(res, 404, __NOT_FOUND("board"));
    const content = await loadBoardContent(req.user, req.params._id, { activities: req.body?.activities, posts: req.body?.posts });
    if (content.error) return res.status(content.error.status).send(content.error.body);
    const payload = boardPayloadOf(content);
    if (Buffer.byteLength(JSON.stringify(payload), "utf8") > TEMPLATE_PAYLOAD_MAX_BYTES) return send(res, 413, FIELD_INVALID("payload"));
    const file = exportTemplateFile({ kind: BOARD, locale: await localeOfUser(req.user), version: TEMPLATE_FORMAT_VERSION, title: payload.name, description: payload.description, payload });
    return res.status(200).send({ file });
  } catch (err) {
    if (sendRefusal(res, err)) return undefined;
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.BoardAPI
 * @function CBoardFromFile API
 * @description 보드 파일을 올려 새 보드를 만든다(보드 만들기와 같은 권한). 활동은 비공개로, 문서는 초안으로 들어간다.
 * 보드 파일이 아니거나 틀린 파일은 400이고 아무것도 만들지 않는다. 이름이 그 학교의 보드와 겹치면 「이름 (2)」처럼 붙인다.
 *
 * @param {"POST"} req.method
 * @param {"/boards/file"} req.url
 * @param {string} req.body.school - 보드를 만들 학교의 _id
 * @param {Object} req.body.file - 파일을 JSON으로 읽은 값
 * @param {string} [req.body.name] - 보드 이름. 없으면 파일에 적힌 이름
 * @param {string} [req.body.season] - 화면이 보고 있는 학기(만들 권한과 AI 대화 칸을 쓸 수 있는지 본다)
 * @param {Object} res.board
 * @param {{ activities: number, posts: number }} res.counts
 */
export const upload = async (req, res) => {
  try {
    const body = req.body || {};
    for (const key of ["school", "file"]) if (body[key] === undefined || body[key] === null) return send(res, 400, FIELD_REQUIRED(key));
    if (body.name !== undefined && (typeof body.name !== "string" || body.name.trim().length > 120)) return send(res, 400, FIELD_INVALID("name"));
    const school = isId(body.school) ? await School(req.user.academyId).findById(body.school).select("schoolId schoolName boardCreationPermission").lean() : null;
    if (!school) return send(res, 404, __NOT_FOUND("school"));
    const { allowed, isManager } = await boardCreationAccess(req.user.academyId, req.user, school, body.season);
    if (!allowed) return send(res, 403, PERMISSION_DENIED);
    const read = readTemplateFile(body.file);
    if (read.kind !== BOARD) return send(res, 400, FIELD_INVALID("file"));
    const made = await receiveBoard({ user: req.user, school, isManager, portable: read.payload, name: body.name, zone: await requestTimeZone(req), seasonId: body.season });
    return res.status(200).send(made);
  } catch (err) {
    if (sendRefusal(res, err)) return undefined;
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
