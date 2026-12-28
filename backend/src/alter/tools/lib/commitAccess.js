/**
 * 확인 카드를 누른 뒤 저장하거나 다시 확인할 때 쓰는 공통 도움(writeConfirm, writeRecheck).
 * 카드를 만든 뒤 학교나 학기 접근이 바뀌었을 수 있어 누를 때마다 다시 본다.
 */

import { toPublicAlterError } from "../../core/errors.js";
import { saidOf } from "../../core/say.js";
import { resolveAlterContext } from "../../policy/access.js";
import { schoolTimeZone } from "../../../utils/schoolTime.js";

/** 저장 결과의 바로가기. 앱 안 경로("/"로 시작)만, 네 개까지. 링크 칩과 같은 모양({ kind, title, path })이다. i18n: 이름의 종류와 값(다른 언어 화면용, core/say.js openTitle). */
export const appLinks = (links) =>
  (Array.isArray(links) ? links : [])
    .filter((link) => link && typeof link.path === "string" && link.path.startsWith("/") && !link.path.startsWith("//"))
    .filter((link) => !link.path.includes("://") && !link.path.includes("\\"))
    .map((link) => ({ kind: "page", title: String(link.title || "열기").slice(0, 40), path: link.path.slice(0, 300), ...(saidOf(link.title || "열기") ? { i18n: saidOf(link.title || "열기") } : {}) }))
    .slice(0, 4);

export const resolveCommitAccess = async ({ academyId, user, seasonId }, deps = {}) => {
  try {
    const access = await (deps.resolveAccess || resolveAlterContext)(academyId, user, seasonId, {
      runner: "chat",
      skipQuota: true,
      // 학생 모드의 쓰기는 게이트가 studentAllowed로 다시 거른다.
      allowStudent: true,
      // 학기 없는 학교의 쓰기도 게이트가 표(core/withoutSeason.js)로 다시 거른다.
      allowSchool: "member",
    });
    // 저장도 카드를 만든 턴과 같은 학교 시간대로 읽는다(시각 글을 다시 풀 때).
    return { access, timeZone: schoolTimeZone({ academy: access?.academy }) };
  } catch (err) {
    const status = Number(err?.status) || 500;
    const code = status === 404 ? "NOT_FOUND" : status === 403 ? "FORBIDDEN" : "INVALID";
    return { failed: { ok: false, code, message: toPublicAlterError(err).message } };
  }
};
