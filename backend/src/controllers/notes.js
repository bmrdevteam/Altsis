/**
 * NoteAPI namespace
 * @namespace APIs.NoteAPI
 * @description 본인만 보는 메모지. 알림이 있는 것(kind reminder)과 없는 것(kind memo)을 한 모양으로 준다. 규칙은 services/personalNotes.js에 있다.
 */
import { logger } from "../log/logger.js";
import { __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { NOTE_KINDS, NoteError, createNote, deleteNote, listDoneNotes, listOpenNotes, markNote, updateNote } from "../services/personalNotes.js";

const contextOf = (req) => ({ academyId: req.user.academyId, user: req.user });

/** 처리기 하나. 결과가 없으면(남의 것이거나 지워진 것) 404로 답한다. */
const answer = (work) => async (req, res) => {
  try {
    const { kind } = req.params;
    const result = kind === undefined || NOTE_KINDS.includes(kind) ? await work(contextOf(req), req) : null;
    if (!result) return res.status(404).send({ message: __NOT_FOUND("note") });
    return res.status(200).send(result === true ? {} : result);
  } catch (err) {
    if (err instanceof NoteError) return res.status(err.status).send({ message: err.message });
    logger.error(`note ${req.method} ${req.path}: ${err.message}`);
    return fail(res, 500, "serverError");
  }
};

/** 본문에서 쓰는 칸만. */
const inputOf = ({ body }) => ({ text: body?.text, at: body?.at, files: body?.files });

/** @memberof APIs.NoteAPI
 * @function RNotes API
 * @description 끝내지 않은 메모지. query.range가 done이면 끝낸 것 */
export const find = answer(async (ctx, req) => ({ notes: await (req.query.range === "done" ? listDoneNotes : listOpenNotes)(ctx) }));

/** @memberof APIs.NoteAPI
 * @function CNote API
 * @description 만들기. body: { text, at: ISO 시각 또는 null, files: 내 드라이브 파일 id[] } */
export const create = answer(async (ctx, req) => ({ note: await createNote(ctx, inputOf(req)) }));

/** @memberof APIs.NoteAPI
 * @function UNote API
 * @description 고치기. 보내지 않은 칸은 그대로다. at으로 알림을 켜고 끄면 kind와 id가 바뀐다 */
export const update = answer(async (ctx, req) => {
  const note = await updateNote(ctx, req.params.kind, req.params.id, inputOf(req));
  return note && { note };
});

/** @memberof APIs.NoteAPI
 * @function UCompleteNote API
 * @description 끝낸 것으로 두기 */
export const complete = answer((ctx, req) => markNote(ctx, req.params.kind, req.params.id, true));

/** @memberof APIs.NoteAPI
 * @function UReopenNote API
 * @description 끝낸 것을 되돌리기 */
export const reopen = answer((ctx, req) => markNote(ctx, req.params.kind, req.params.id, false));

/** @memberof APIs.NoteAPI
 * @function DNote API
 * @description 지우기. 붙여 올린 파일은 내 드라이브 휴지통으로 간다 */
export const remove = answer((ctx, req) => deleteNote(ctx, req.params.kind, req.params.id));
