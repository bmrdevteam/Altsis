/**
 * 외부 공유: 보드 문서.
 * 켜는 사람은 그 글을 고칠 수 있는 교사와 학교 관리자다. 밖에는 제목·본문·첨부만 나가고
 * 글쓴이, 댓글, 설문, 조회수는 싣지 않는다. 홈페이지 글은 postPublicLink.js가 맡는다.
 */
import { parseSheetDeclaration } from "../../utils/mergeEngine.js";
import { isSchoolManager } from "../../utils/schoolManager.js";
import { loadLivePostBoard, loadReadablePost } from "../livePostBoard.js";
import { schoolBoardOff } from "../materialScope.js";
import { canEditPost, postBoardSchool } from "../postEditAccess.js";
import { isPostFileKey } from "../postFileAccess.js";
import { liveSourceOf } from "../postSource.js";
import { ShareError, missing, refused } from "./errors.js";

/**
 * 밖에 보일 수 없는 글이면 그 까닭(문장의 종류).
 * 기록을 불러와 채우는 글({{#sheet}})은 학생의 응답이 본문이 되므로 내보내지 않는다.
 */
const whyHidden = (post) => {
  if (post.isDraft || liveSourceOf(post)?.mode === "site") return "shareOnlyPublicDoc";
  if (!liveSourceOf(post) && parseSheetDeclaration(post.content || "").sheetName) return "shareHasRecords";
  return null;
};

/** 링크를 다룰 수 있는 글을 연다. */
export const manage = async ({ academyId, user }, id) => {
  const { post, board, role, error } = await loadReadablePost(academyId, id, user, { lean: true });
  if (error) throw error.status === 404 ? missing() : refused();
  const school = postBoardSchool(board);
  const isStaff = role === "teacher" || isSchoolManager(user, school);
  if (!isStaff || !canEditPost(user, post, board)) throw refused();
  const reason = whyHidden(post);
  if (reason) throw new ShareError(409, reason);
  return { school, needsDownload: false };
};

const webUrl = (value) => {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
};

/** 첨부 하나를 밖에 보일 모습으로. 보일 수 없으면 null */
const shownAttachment = (academyId, file) => {
  if ((file.type || "file") === "file") {
    return isPostFileKey(academyId, file.key) ? { name: file.fileName || "", size: file.fileSize || 0, key: file.key } : null;
  }
  const url = webUrl(file.url);
  return url && { name: file.ogTitle || file.fileName || url, url };
};

/** 지금 밖에 보이는 모습. 보일 수 없으면 null */
export const show = async (academyId, id) => {
  const { post, board, error } = await loadLivePostBoard(academyId, id, { lean: true });
  if (error || whyHidden(post) || (await schoolBoardOff(academyId, board))) return null;
  const source = liveSourceOf(post);
  const attached = post.attachments || [];
  const original = source && attached.find((file) => file.key === source.key);
  return {
    title: post.title || "",
    mode: source ? source.mode : "document",
    ...(source ? { main: { name: original.fileName, size: original.fileSize || 0, key: source.key } } : { content: post.content || "" }),
    attachments: attached.filter((file) => file !== original).map((file) => shownAttachment(academyId, file)).filter(Boolean),
  };
};
