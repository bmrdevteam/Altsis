/**
 * 셈 스킬이 쓰는 학생 명단. 「1반 2반 전원 이름으로 여섯 팀 짜 줘」를 첨부 파일이 없다며 하지 않았다(2027-01-01 비교 측정).
 * 학교 관리자는 학교 학생, 그 밖의 교사는 맡은 학생(담임 반과 내 수업)을 읽는다. 권한과 범위는 도구의 것 그대로다(registry.js runTool).
 */
import { newTurnFacts } from "../../agent/turnTools.js";
import { canReadSchoolUsers } from "../../policy/schoolUserAccess.js";
import { allowListedTool } from "../../policy/skillGate.js";
import getMyStudents from "../../tools/defs/getMyStudents.tool.js";
import searchSchoolUsers from "../../tools/defs/searchSchoolUsers.tool.js";
import { MY_STUDENTS_LIMIT } from "../../tools/lib/myStudents.js";
import { SCHOOL_USERS_LIMIT } from "../../tools/lib/schoolUsers.js";
import { runTool } from "../../tools/registry.js";

export const STUDENT_FILE = "학생 명단.csv";
const cell = (value) => String(value || "").replace(/[,\n]/g, " ").trim();

/**
 * @param {{ ctx: object, skillGate: object, grade?: string, run?: Function }} input grade: 한 학년만 볼 때의 학년(숫자)
 * @returns {Promise<{ file: { name: string, text: string }, note: string, tool: string } | { miss: string }>}
 */
export const readStudentList = async ({ ctx, skillGate, grade = "", run = runTool }) => {
  const whole = canReadSchoolUsers(ctx.user, ctx.school?._id || ctx.season?.school) && allowListedTool(searchSchoolUsers, skillGate);
  const tool = whole ? searchSchoolUsers : getMyStudents;
  if (!allowListedTool(tool, skillGate)) return { miss: "이 계정으로는 학생 명단을 읽을 수 없습니다." };
  const args = whole ? { seasonRole: "student", limit: SCHOOL_USERS_LIMIT, ...(grade ? { grade } : {}) } : { scope: "all", limit: MY_STUDENTS_LIMIT };
  const found = await run(tool, { ...ctx, turnFacts: newTurnFacts([tool]), mode: "chat", skillGate }, args);
  const rows = (whole ? found?.users : found?.students) || [];
  if (!rows.length) return { miss: String(found?.summary || "읽은 학생이 없습니다.") };
  const total = Math.max(Number(found.total) || 0, rows.length);
  return {
    file: { name: STUDENT_FILE, text: ["이름,학년,반", ...rows.map((row) => [row.name, row.grade, row.group].map(cell).join(","))].join("\n") },
    note: `${whole ? "지금 학기에 등록된 학교 학생입니다." : "교사가 맡은 학생(담임 반과 내 수업)만 있습니다. 부탁한 반 학생이 다 있는지 모르면 그렇게 밝힙니다."}${total > rows.length ? ` ${total}명 가운데 앞 ${rows.length}명만 읽었으니 빠진 학생이 있다고 밝힙니다.` : ""}`,
    tool: tool.name,
  };
};
