/**
 * 저장 확인 다시 하기(#879 Q1 B). 확인 카드로 저장한 뒤 다시 읽어 맞지 않았거나 읽지 못했으면
 * 화면이 "확인 안 됨"과 "다시 확인"을 보인다. 이 파일은 그 "다시 확인"이다.
 *
 * 카드에 남긴 입력과 저장 결과(redeemWrite가 setRecheck로 남김)로 도구의 verify를 다시 돌린다.
 * 다시 저장하지 않는다. 읽기만 하고, 결과는 감사 기록에 남긴다.
 * 카드를 누른 사람만 다시 확인할 수 있고, 학교 접근은 누를 때마다 다시 본다.
 */

import { loadRecord, noteDispatch, setRecheck } from "../skills/confirmationStore.js";
import { resolveCommitAccess } from "./lib/commitAccess.js";
import { checkSaved, checkText, mergeChecks } from "./lib/verifySaved.js";
import { writeDeps, writeToolOf } from "./writeConfirm.js";
import { say, sayWith } from "../core/say.js";
import { schoolTimeZone } from "../../utils/schoolTime.js";

/** 다시 확인해 보니 저장한 대로일 때 보이는 문장. */
export const RECHECK_OK_TEXT = "다시 확인해 보니 저장한 대로 들어가 있어요.";

const notFound = { ok: false, code: "NOT_FOUND", message: "다시 확인할 저장을 찾을 수 없습니다." };

export const recheckWrite = async ({ academyId, actorId, user, confirmationId }, deps = {}) => {
  const record = await loadRecord(academyId, confirmationId);
  if (!record || record.payload?.kind !== "tool") return notFound;
  if (String(record.actorId || "") !== String(actorId || "")) {
    return { ok: false, code: "FORBIDDEN", message: "이 카드를 누른 사람만 다시 확인할 수 있습니다." };
  }
  const items = Array.isArray(record.payload?.recheck) ? record.payload.recheck : [];
  if (!record.consumed || !items.length) return notFound;
  const seasonId = record.payload?.seasonId || "";
  const { access, failed } = await resolveCommitAccess({ academyId, user, seasonId }, writeDeps.current || deps);
  if (failed) return failed;
  if (!access?.school?._id) return notFound;
  const ctx = { academyId, user, seasonId, school: access.school, schoolId: String(access.school._id), timeZone: schoolTimeZone({ academy: access.academy }), mode: "chat" };
  const results = [];
  for (const item of items) {
    const tool = writeToolOf(item?.toolName);
    const verified = tool ? await checkSaved(tool, ctx, item.input || {}, item.done || {}) : { check: "error" };
    results.push({ item, ...verified });
  }
  const check = mergeChecks(results.map((one) => one.check)) || "none";
  // 이번에도 확인되지 않은 것만 남긴다. 모두 확인되면 비운다.
  const still = results.filter((one) => one.check === "failed" || one.check === "error").map((one) => one.item);
  await setRecheck(academyId, record.id, still);
  await noteDispatch({
    academyId,
    userId: actorId,
    role: record.payload?.role || "",
    skillId: record.skillId,
    kind: "write",
    decision: "recheck",
    reasonCode: check.toUpperCase(),
    confirmationId: record.id,
    query: record.request,
    check,
  });
  const note = results.find((one) => one.note)?.note;
  const text = check === "ok" ? RECHECK_OK_TEXT : check === "failed" ? checkText({ check, note }).trim() : checkText({ check: "error" }).trim();
  // 글의 종류(다른 언어 화면용). 무엇이 맞지 않는지(note)는 종류의 글에 없어 more로 표시한다.
  const kind = check === "ok" ? "say.check.recheckOk" : check === "failed" ? "say.check.unconfirmed" : "say.check.unchecked";
  const said = [sayWith(say(kind).i18n, { more: check === "failed" && Boolean(note) })];
  return { ok: true, recheck: true, check, text, said, skillId: record.skillId };
};
