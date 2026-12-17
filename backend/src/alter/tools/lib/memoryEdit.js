/**
 * 저장한 기억·학교 맥락을 말로 고치거나 지우기(#878 46R). remember 도구의 action edit·remove가 쓴다.
 * 설정 › Alter › 기억 화면의 항목별 「고치기·지우기」와 같은 서비스(services/alterMemories.js, alterSchoolMemories.js)를 부른다.
 * 대상은 지금 저장된 목록에서 사용자가 준 글로 하나만 고른다: 똑같은 글이 먼저, 없으면 그 글을 품은 항목.
 * 여럿이 맞으면 고르지 않고 후보를 돌려준다(다른 기억을 지우지 않게).
 */
import { listMemories, updateMemory, deleteMemory, checkMemoryContent } from "../../../services/alterMemories.js";
import { canWriteSchoolMemory, deleteSchoolMemory, listSchoolMemories, updateSchoolMemory } from "../../../services/alterSchoolMemories.js";
import { schoolOf, storeName } from "./memoryStores.js";
import { quoteWith } from "../../core/particle.js";

const squash = (text) => String(text || "").replace(/[「」'"]/g, "").replace(/\s+/g, "").toLowerCase();

const listOf = (ctx, store) =>
  store === "school"
    ? listSchoolMemories({ academyId: ctx.academyId, user: ctx.user, schoolId: schoolOf(ctx) })
    : listMemories({ academyId: ctx.academyId, userId: ctx.user?._id });

/** 목록에서 target으로 하나 고른다. @returns {{ one?: object, candidates?: object[] }} */
export const pickMemory = (rows, target) => {
  const key = squash(target);
  if (!key) return { candidates: rows };
  const same = rows.filter((row) => squash(row.content) === key);
  if (same.length === 1) return { one: same[0] };
  const holds = rows.filter((row) => squash(row.content).includes(key));
  return holds.length === 1 ? { one: holds[0] } : { candidates: holds };
};

const clip = (text) => (String(text).length > 60 ? `${String(text).slice(0, 60)}…` : String(text));

/** 확인 카드 전: 대상을 고르고 권한·새 글을 검사한다. 실패면 { error, summary }. */
export const proposeMemoryEdit = async (ctx, data, store) => {
  const where = storeName(store);
  if (store === "school" && !canWriteSchoolMemory(ctx.user, schoolOf(ctx))) {
    return { error: "PERMISSION_DENIED", summary: "학교 맥락은 이 학교 관리자만 고치거나 지울 수 있습니다." };
  }
  const rows = await listOf(ctx, store);
  const picked = pickMemory(rows, data.target);
  if (!picked.one) {
    const list = (picked.candidates || []).slice(0, 8).map((row) => `「${clip(row.content)}」`).join(", ");
    return {
      error: "NO_TARGET",
      summary: picked.candidates?.length
        ? `${where}에서 「${clip(data.target || "")}」에 맞는 항목이 ${picked.candidates.length}개입니다: ${list}. 어느 것인지 사용자에게 물으세요.`
        : `${where}에 「${clip(data.target || "")}」에 맞는 항목이 없습니다. 지금 ${where} ${rows.length}개. 다른 저장소(개인 기억·학교 맥락)에 있는지 보고, 없으면 없다고 답하세요.`,
    };
  }
  const old = picked.one;
  if (data.action === "remove") {
    return {
      title: `${where} 지우기`,
      summary: `${where}의 ${quoteWith(clip(old.content), "을/를")} 지웁니다(되돌릴 수 없음).`,
      input: { ...data, store, id: old._id, target: old.content },
      card: { fields: [{ label: "지울 곳", value: where }, { label: "지울 내용", value: old.content }] },
    };
  }
  const text = await checkMemoryContent({ academyId: ctx.academyId, content: data.content || "" });
  return {
    title: `${where} 고치기`,
    summary: `${where}의 ${quoteWith(clip(old.content), "을/를")} ${quoteWith(clip(text), "으로/로")} 고칩니다.`,
    input: { ...data, store, id: old._id, target: old.content, content: text },
    card: { fields: [{ label: "고칠 곳", value: where }, { label: "지금", value: old.content }, { label: "바꿀 내용", value: text }] },
  };
};

/** 카드를 누른 뒤 저장. */
export const commitMemoryEdit = async (ctx, data) => {
  const where = storeName(data.store);
  const base = { academyId: ctx.academyId, id: data.id };
  if (data.action === "remove") {
    if (data.store === "school") await deleteSchoolMemory({ ...base, user: ctx.user, schoolId: schoolOf(ctx) });
    else await deleteMemory({ ...base, userId: ctx.user?._id });
    return { summary: `${where}에서 ${quoteWith(clip(data.target), "을/를")} 지웠습니다.`, expect: { id: data.id, removed: true, store: data.store } };
  }
  const saved =
    data.store === "school"
      ? await updateSchoolMemory({ ...base, user: ctx.user, schoolId: schoolOf(ctx), content: data.content })
      : await updateMemory({ ...base, userId: ctx.user?._id, content: data.content });
  return { summary: `${where}의 항목을 ${quoteWith(clip(saved.content), "으로/로")} 고쳤습니다.`, expect: { id: data.id, content: saved.content, store: data.store } };
};
