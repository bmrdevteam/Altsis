/**
 * 학사 검색에서 사용자가 따옴표로 준 글자를 코드가 센다(#1242 17라운드).
 *
 * 「'[Muse 시험]'이 들어간 양식」을 검색 모델이 SQL로 옮기면 괄호를 빼거나 한 표만 읽어, 관리자 양식 셋을 빠뜨리고
 * 괄호 없는 양식을 섞었다. 검색 결과가 12행인 턴에도 답이 「찾지 못했습니다」였다. 따옴표 글자는 사용자가 정한
 * 글자 그대로의 조건이므로 SQL에 맡기지 않는다: SQL이 읽은 표(양식이면 두 양식 표 모두)의 제목에서 그 글자가
 * 그대로 든 행을 세어 답이 지켜야 할 수(core/counts)로 낸다. 사실 줄은 제목을 담아, 답이 빠뜨리면 다시 쓰게 된다.
 */

import { quotedNames } from "../alter/core/quotedName.js";
import { particle } from "../alter/core/particle.js";
import { count } from "../alter/core/counts.js";

/** 한쪽을 읽으면 함께 세는 표. 「양식」은 보드 활동 양식과 관리자 양식 두 표에 나뉘어 있다. */
const SIBLINGS = { forms: ["admin_forms"], admin_forms: ["forms"] };
const LABELS = { forms: "보드 활동 양식", admin_forms: "관리자 양식" };
const TITLE_MAX = 8;

/**
 * @param {{ question: string, specs: object[], tables: string[], grade?: unknown, load: Function }} args
 *   load는 loadCatalogTables(specs, names, ctx). 걸러진 행이 아니라 표 전체를 다시 읽는다(SQL 조건과 무관하게 세려고).
 * @returns {Promise<object[]>} 답이 지킬 수(core/counts). 따옴표가 없거나 제목 칸이 있는 표가 아니면 [].
 */
export const quotedTitleFacts = async ({ question, specs = [], tables = [], grade, load }) => {
  const names = [...new Set(quotedNames(question))];
  if (!names.length || typeof load !== "function") return [];
  const courses = await quotedCourseFacts({ names, specs, tables, grade, load });
  if (courses.length) return courses;
  const hasTitle = (name) => specs.some((spec) => spec.name === name && (spec.columns || []).some((col) => col.name === "title"));
  const want = [...new Set(tables.flatMap((name) => [name, ...(SIBLINGS[name] || [])]))].filter(hasTitle);
  if (!want.length) return [];
  try {
    const loaded = (await load(specs, want, { grade })) || [];
    return names.flatMap((name) =>
      loaded.map((table) => {
        const needle = name.toLowerCase();
        const hits = (table.rows || []).filter((row) => String(row.title || "").toLowerCase().includes(needle));
        const titles = hits.slice(0, TITLE_MAX).map((row) => {
          const count = row.question_count === "" || row.question_count === undefined ? "" : ` 질문 ${row.question_count}개`;
          return `「${row.title}」${count}`;
        });
        const cut = table.truncated ? "(표가 잘려 더 있을 수 있음)" : "";
        return count({ what: `제목에 '${name}'${particle(name, "이/가")} 그대로 든 ${LABELS[table.name] || table.name}${cut}`, n: hits.length, unit: "개", names: titles, more: hits.length > titles.length });
      })
    );
  } catch {
    return [];
  }
};

/** 수업을 읽은 표(수업·수강). 수강 표가 0행이어도 그 수업이 있는지는 수업 표가 안다. */
const COURSE_TABLES = new Set(["syllabi", "enrollments"]);

/**
 * 따옴표로 준 수업 이름이 학기 수업 목록에 있는지와 수강 인원(#2434: 「1학년 국어」 수강생 0명인데 수강 표가 0행이라
 * 「수업을 찾지 못했습니다」라고 답함). 수업 표 전체를 읽어 이름이 든 수업과 그 수강 인원을 답이 지킬 수로 낸다.
 */
const quotedCourseFacts = async ({ names, specs, tables, grade, load }) => {
  if (!tables.some((name) => COURSE_TABLES.has(name)) || !specs.some((spec) => spec.name === "syllabi")) return [];
  try {
    const [table] = (await load(specs, ["syllabi"], { grade })) || [];
    if (!table) return [];
    return names.map((name) => {
      const needle = name.toLowerCase();
      const hits = (table.rows || []).filter((row) => String(row.class_title || "").toLowerCase().includes(needle));
      const titles = hits.slice(0, TITLE_MAX).map((row) => `「${row.class_title}」 수강 ${Number(row.student_count) || 0}명${row.student_limit ? `/정원 ${row.student_limit}` : ""}`);
      // 이름과 인원을 한 행에서 함께 읽었다고 밝힌다: 검색 결과 행에 수업 이름 칸이 없어 「그 수업의 인원인지 확인하지 못했다」고 흔들었다(#2444).
      const basis = hits.length ? "수업 이름과 수강 인원을 수업 표의 같은 행에서 함께 읽음" : "";
      return count({ what: `이번 학기 수업 목록에서 이름에 '${name}'${particle(name, "이/가")} 든 수업`, n: hits.length, unit: "개", basis, names: titles, more: hits.length > titles.length });
    });
  } catch {
    return [];
  }
};
