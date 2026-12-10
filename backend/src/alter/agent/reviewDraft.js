/**
 * 초안 자체 검토. 에이전트가 문서·활동 초안을 만들면 한 번 더 읽고, 지어낸 사실·요청과 어긋난 곳·
 * 맞춤법·빠진 요소를 고쳐 다시 쓴다. 고칠 곳이 없으면 그대로 둔다.
 * 검토가 실패하거나 답의 모양이 이상하면 원래 초안을 그대로 쓴다(검토 때문에 답이 망가지지 않게).
 */

const MIN_REVIEW_CHARS = 80;
const MAX_REVIEW_CHARS = 20000;

const REVIEW_SYSTEM = [
  "당신은 학교 문서 검토자입니다. 사용자의 요청과 초안 본문을 읽고 아래만 고칩니다.",
  "1) 요청이나 자료에 없는 날짜·시간·이름·숫자를 확정된 것처럼 쓴 곳 → '추후 안내' 같은 빈칸으로 바꿉니다.",
  "2) 요청과 어긋난 곳. 3) 맞춤법·띄어쓰기·어색한 문장. 4) 같은 말 반복.",
  "5) 목적에 비해 빠진 핵심 항목(안내문이면 대상·방법·유의 사항·문의, 활동이면 목표·준비물·순서·안전)을 일반적인 수준으로 보완합니다. 특정 사실은 지어내지 않고 '(추후 안내)'로 둡니다.",
  "사용자가 정한 형식·분량·항목은 지킵니다. 짧은 공지나 간단한 양식을 억지로 늘리지 않습니다.",
  "문체는 그대로 둡니다. 내용이 빈약하면 늘려도 되지만 같은 말을 되풀이해 늘리지 않습니다.",
  '답은 JSON 하나만 씁니다. 고칠 곳이 없으면 {"fixes":0}. 있으면 {"fixes":고친 곳 수,"notes":["무엇을 고쳤는지 짧게"],"content":"고친 전체 본문"}.',
].join("\n");

/** 검토할 본문이 있는 초안인가. 문서는 본문, 활동은 설명을 본다. */
export const reviewTarget = (draft) => {
  if (!draft || typeof draft !== "object") return null;
  const field = draft.kind === "document" ? "content" : draft.kind === "activity" ? "description" : null;
  if (!field) return null;
  const text = typeof draft[field] === "string" ? draft[field] : "";
  if (text.trim().length < MIN_REVIEW_CHARS || text.length > MAX_REVIEW_CHARS) return null;
  return { field, text };
};

const jsonFrom = (raw) => {
  const text = String(raw || "")
    .replace(/^```(?:json|alter)?\s*/i, "")
    .replace(/```\s*$/, "")
    .trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
};

/**
 * 모델 답을 검토 결과로 읽는다. 고친 본문이 원래보다 지나치게 짧거나 길면 받아들이지 않는다.
 * @returns {{ fixes: number, notes: string[], content: string|null } | null}
 */
export const parseReview = (raw, original) => {
  const data = jsonFrom(raw);
  if (!data || typeof data !== "object") return null;
  const fixes = Number.isInteger(data.fixes) ? data.fixes : Number.parseInt(data.fixes, 10);
  if (!Number.isFinite(fixes) || fixes < 0) return null;
  if (fixes === 0) return { fixes: 0, notes: [], content: null };
  const content = typeof data.content === "string" ? data.content.trim() : "";
  const base = String(original || "").trim().length;
  if (!content || content.length < base * 0.6 || content.length > base * 3 + 600) return null;
  if (content === String(original || "").trim()) return { fixes: 0, notes: [], content: null };
  const notes = (Array.isArray(data.notes) ? data.notes : [])
    .map((note) => String(note || "").replace(/\s+/g, " ").trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 5);
  return { fixes: Math.min(fixes, 50), notes, content };
};

/**
 * 초안을 한 번 검토해 고친 초안과 검토 기록을 돌려준다. 검토할 수 없으면 원래 초안을 그대로 준다.
 * @param {{ draft: object, request: string, generate: Function, emit?: Function }} params
 */
export const reviewDraft = async ({ draft, request, generate, emit = () => {} }) => {
  const target = reviewTarget(draft);
  if (!target) return { draft, review: null };
  emit("step", { message: "초안을 검토하는 중..." });
  let raw = "";
  try {
    const turn = await generate({
      systemInstruction: REVIEW_SYSTEM,
      messages: [
        {
          role: "user",
          content: `<request>\n${String(request || "").slice(0, 2000)}\n</request>\n<draft>\n${target.text}\n</draft>`,
        },
      ],
      tools: [],
      toolChoice: "none",
      forceFinal: true,
    });
    if (turn === null) return { draft, review: null };
    raw = turn?.text || "";
  } catch {
    emit("step", { message: "검토를 건너뛰었어요" });
    return { draft, review: null };
  }
  const result = parseReview(raw, target.text);
  if (!result) {
    emit("step", { message: "검토 · 그대로 두었어요" });
    return { draft, review: { fixes: 0, notes: [] } };
  }
  if (!result.fixes || !result.content) {
    emit("step", { message: "검토 · 고칠 곳 없음" });
    return { draft, review: { fixes: 0, notes: [] } };
  }
  emit("step", { message: `검토 · ${result.fixes}곳 고침` });
  return {
    draft: { ...draft, [target.field]: result.content },
    review: { fixes: result.fixes, notes: result.notes },
  };
};
