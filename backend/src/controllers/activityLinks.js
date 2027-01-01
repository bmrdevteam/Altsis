/**
 * 활동을 쓸 때 돕는 자료: 학생 찾기(사람 질문), 앞 활동의 답 이어 쓰기.
 * @namespace APIs.ActivityLinkAPI
 */
import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { FIELD_INVALID, PERMISSION_DENIED } from "../messages/index.js";
import { bodyOf, fail } from "../messages/sentences.js";
import { carryInto, nextOfRow } from "../services/activityNext.js";
import { findActivityStudents } from "../services/activityStudents.js";
import { isFormMember } from "../services/altForms.js";
import { boardAccess } from "../services/boardAccess.js";
import { loadLiveFormBoard } from "../services/liveFormBoard.js";

/** 이 사람이 볼 수 있는 활동과 그 보드. 아니면 답을 보내고 null */
const readableForm = async (req, res) => {
  const { academyId } = req.user;
  if (!mongoose.isValidObjectId(req.query.form)) return res.status(400).send({ message: FIELD_INVALID("form") }), null;
  const { form, board, error } = await loadLiveFormBoard(academyId, req.query.form);
  if (error) return res.status(error.status).send(bodyOf(error)), null;
  const viewer = await boardAccess(academyId, board, req.user);
  if (!viewer.canRead || !isFormMember(form, board, req.user, viewer)) return res.status(403).send({ message: PERMISSION_DENIED }), null;
  return { form, board };
};

const handled = (work) => async (req, res) => {
  try {
    await work(req, res);
  } catch (err) {
    logger.error(err.message);
    fail(res, 500, "serverError");
  }
};

/** GET /alt-sheet-rows/students?form=&q= — 사람 질문에서 고를 학생 */
export const findStudents = handled(async (req, res) => {
  const found = await readableForm(req, res);
  if (!found) return;
  // 학생을 묻지 않는 활동으로 명단을 읽지 못하게 한다
  if (!found.form.fields.some((field) => field.type === "userSelect" && field.validation?.people === "student")) return res.status(403).send({ message: PERMISSION_DENIED });
  res.status(200).send(await findActivityStudents({ academyId: req.user.academyId, board: found.board, user: req.user, q: req.query.q }));
});

/** GET /alt-sheet-rows/carry?form= — 이 활동에 이어 쓸 수 있는 내 응답 */
export const findCarry = handled(async (req, res) => {
  const found = await readableForm(req, res);
  if (!found) return;
  res.status(200).send(await carryInto({ academyId: req.user.academyId, user: req.user, target: found.form }));
});

/** GET /alt-sheet-rows/next?row= — 내가 낸 응답에서 이어 쓸 활동 */
export const findNext = handled(async (req, res) => {
  res.status(200).send({ next: await nextOfRow({ academyId: req.user.academyId, user: req.user, rowId: req.query.row }) });
});
