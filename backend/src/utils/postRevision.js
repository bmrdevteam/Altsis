/**
 * 게시글 동시 수정 감지.
 *
 * 편집 화면은 불러온 때의 revision을 baseRevision으로 보낸다. 그사이 다른 사람이
 * 제목·본문을 저장해 revision이 올라갔으면 덮어쓰지 않고 409로 알린다.
 * baseRevision을 보내지 않는 호출(예전 화면, Alter 등)은 예전처럼 저장한다.
 * force가 true면 사용자가 덮어쓰기를 고른 것이므로 저장한다.
 */

export const POST_CONFLICT = "POST_CONFLICT";

export const currentRevision = (post) => {
  const n = Number(post?.revision);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

export const findPostConflict = (post, body) => {
  if (!body || !("baseRevision" in body) || body.force === true) return null;
  const base = Number(body.baseRevision);
  if (!Number.isFinite(base)) return null;
  const now = currentRevision(post);
  if (base === now) return null;
  return {
    message: POST_CONFLICT,
    revision: now,
    updatedAt: post?.updatedAt || null,
    lastEditorName: post?.lastEditorName || null,
  };
};

/** 제목이나 본문이 실제로 바뀌는 저장이면 revision을 올린다. */
export const changesPostText = (post, body) =>
  (!!body?.title && body.title !== post?.title) ||
  (!!body?.content && body.content !== post?.content);
