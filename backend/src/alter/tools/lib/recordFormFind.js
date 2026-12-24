/**
 * 이름이 학교 기록 양식 항목(학교 관리 「기록」 탭, School.formArchive)이면 그 탭 바로가기를 준다(#846 45R).
 * 「방금 고친 '[피클 시험] 45R 임시 기록' 양식을 다시 열어 줘」에서 양식 찾기가 보드 양식과 관리자 양식만 보고
 * 「찾지 못했습니다」 뒤 다른 학교 관리자 양식 12건을 늘어놓았다. 기록 양식은 학교 관리자만 고치므로 같은 사람에게만 알려 준다.
 */
import { openTitle } from "../../core/say.js";
import { canManageRecordForm, canManageRecordForms } from "../../policy/recordFormAccess.js";
import { isSafeAppPath } from "../../../services/alterGuideLinks.js";
import { quoteWith } from "../../core/particle.js";
import { loadSchool, recordTabPath, schoolOf } from "./recordFormPlan.js";

const squash = (text) => String(text || "").replace(/[「」'"]/g, "").replace(/\s+/g, "").toLowerCase();

const matches = (rows, query) => {
  const named = (rows || []).filter((row) => row?.label);
  const exact = named.filter((row) => squash(row.label) === query);
  return exact.length ? exact : named.filter((row) => squash(row.label).includes(query) || (squash(row.label).length >= 4 && query.includes(squash(row.label))));
};

/** @returns {Promise<{ summary: string, display: string, links: object[] } | null>} */
export const recordFormElsewhere = async (ctx, name) => {
  const query = squash(name);
  const schoolId = schoolOf(ctx);
  if (!query || !schoolId || !canManageRecordForms(ctx.user) || !canManageRecordForm(ctx.user, schoolId)) return null;
  let school = null;
  try {
    school = await loadSchool(ctx, schoolId);
  } catch {
    return null;
  }
  const live = matches(school?.formArchive, query);
  const archived = live.length ? [] : matches(school?.deletedFormArchive, query);
  const hits = live.length ? live : archived;
  if (!hits.length) return null;
  // 목록에 있는 항목 하나면 그 항목 편집 창을 바로 여는 주소를 준다(휴지통 항목은 탭만).
  const one = live.length === 1 ? String(live[0].label) : "";
  const path = recordTabPath(schoolId, one);
  const links = isSafeAppPath(path.split("#")[0]) ? [{ kind: "page", title: one ? openTitle(one, "openRecordItem") : "학교 관리 「기록」 탭", path }] : [];
  const names = hits.slice(0, 5).map((row) => `「${row.label}」`).join(", ");
  const where = archived.length ? "기록 탭 보관함에 있는(지운) 기록 양식 항목" : "학교 설정에 저장된 기록 양식 항목";
  const lead = hits.length === 1 ? `${quoteWith(String(hits[0].label).slice(0, 60), "은/는")} 이 학교의 ${where}입니다` : `이름이 맞는 기록 양식 항목 ${hits.length}개(${names})는 이 학교의 ${where}입니다`;
  return {
    summary: `${lead}(보드 활동·관리자 양식이 아님). ${one ? "바로가기로 그 항목 편집 창이 열립니다." : "바로가기로 학교 관리 「기록」 탭을 열면 됩니다."} 찾지 못했다고 하거나 다른 양식 목록을 늘어놓지 마세요. 항목·칸 내용은 manage_record_form list로 읽습니다.`,
    display: "기록 양식",
    links,
  };
};
