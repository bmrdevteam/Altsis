/**
 * 다음 턴 모델에게 넘길 기록 줄. 모델은 화면을 보지 못하므로, 초안 본문과 함께
 * 사용자가 지금 그 카드에서 무엇을 할 수 있는지 적는다. 이것이 없으면 "PDF로도 받을 수 있어?" 같은
 * 질문에 문서를 다시 써 버린다(2026-12-11 실측: 새 카드가 생기고 본문에 질문이 끼어듦).
 * 버튼 이름은 카드 메뉴 이름(DRAFT_CARD_LABEL)·DraftDestinationRow와 같게 둔다.
 */
import { DRAFT_CARD_LABEL as L } from "./draftCardActions";
import { webDocFromDraft } from "./webDoc";

const MENU = `⋯ 메뉴의 ${L.full}, ${L.copy}, ${L.pdf}`;
const CARD_ACTIONS: Record<string, string> = {
  document: `${MENU}, ${L.markdown}, 넣을 곳을 골라 이동해 채우기`,
  activity: `${MENU}, 넣을 곳을 골라 이동해 채우기`,
};

// 웹 문서 카드 버튼(WebDocCard 메뉴와 같은 이름).
const WEB_ACTIONS = "실행하기, 전체 화면, 코드 보기·복사, HTML 파일로 받기, 고쳐 달라고 하기";
// 머리 줄은 화면이 남긴 기록 표시다. 모델이 이 꼴을 흉내 내 제목·본문·답에 쓴 일이 있어(2026-12-19 시험 서버) 그러지 말라고 적는다.
// 서버 core/draftEdit.js(unmarkDoc)는 흉내 낸 줄을 떼어 낸다.
const NOT_TO_COPY = "이 대괄호 줄은 화면 기록이라 답·문서 제목·본문에 쓰지 않음, 고치려면 문서 도구를 다시 부름";

/** 가장 최근 초안 기록 줄의 길이 한도(서버 AGENT_HISTORY_DRAFT_CHARS). */
export const DRAFT_HISTORY_CHARS = 12000;
/** 앞에서 만든 초안들을 합쳐 넘기는 길이(서버 AGENT_HISTORY_DRAFTS_TOTAL). */
export const DRAFTS_TOTAL_CHARS = 24000;
/** 그 밖의 오래된 초안은 앞부분만. */
const OLD_DRAFT_CHARS = 1500;
const CUT_LINE = "\n[이 문서의 뒷부분은 기록에 싣지 못했습니다. 없다고 하지 말고, 뒷부분이 필요하면 확인하지 못했다고 말하세요.]";

/** 초안 본문들(오래된 것부터)을 기록에 실을 길이로 줄인다. 최근 것부터 온전히 두고, 자른 글에는 잘렸다고 적는다. */
export const fitDrafts = (bodies: string[]): string[] => {
  let room = DRAFTS_TOTAL_CHARS;
  return [...bodies]
    .reverse()
    .map((body) => {
      const size = Math.min(body.length, DRAFT_HISTORY_CHARS);
      const max = size <= room ? DRAFT_HISTORY_CHARS : OLD_DRAFT_CHARS;
      room -= size;
      return body.length <= max ? body : `${body.slice(0, max - CUT_LINE.length)}${CUT_LINE}`;
    })
    .reverse();
};

/** 카드가 있는 초안의 기록 줄. 본문이 없으면 빈 문자열. */
export const draftBodyForHistory = (draft: unknown): string => {
  const earlier = (draft as { earlier?: unknown } | null | undefined)?.earlier;
  // 마지막에 만든 문서가 앞이다. 길이 한도에 걸리면 먼저 만든 문서의 뒤가 잘린다.
  return [draft, ...(Array.isArray(earlier) ? earlier : [])].map(oneDraftLine).filter(Boolean).join("\n\n");
};

type TRow = { studentId?: string; studentName?: string; values?: Record<string, string> };

/**
 * 학생별 평가·기록 초안. 카드에만 있고 기록에는 요약뿐이라 「박도윤 것만 짧게」에 고칠 글이 없었다(2026-12-30).
 * 저장 도구에 옮겨 적을 수 있게 학생·칸 이름을 그대로 둔다.
 */
const studentDraftLine = (draft: { kind?: string; classTitle?: string; archiveLabel?: string; rows?: unknown }): string => {
  const rows = (Array.isArray(draft.rows) ? draft.rows : []) as TRow[];
  const body = rows
    .map((row) => {
      const cells = Object.entries(row?.values || {}).filter(([, value]) => String(value || "").trim());
      return cells.length ? [`## ${row.studentName || row.studentId || ""}`, ...cells.map(([label, value]) => `- ${label}: ${String(value).trim()}`)].join("\n") : "";
    })
    .filter(Boolean)
    .join("\n");
  if (!body) return "";
  const what = draft.kind === "archive" ? "기록" : "평가";
  const name = draft.classTitle ? `「${draft.classTitle}」` : "";
  return `[작성한 ${what} 초안${name}. 아직 저장하지 않은 학생별 글. 이 대괄호 줄은 화면 기록이라 답에 쓰지 않음, 고치라는 말이면 말한 학생·칸의 글만 고쳐 저장 도구의 확인 카드로 내고 나머지 학생은 그대로 둠]\n${body}`;
};

const oneDraftLine = (draft: unknown): string => {
  if (!draft || typeof draft !== "object") return "";
  if (["evaluation", "archive"].includes(String((draft as { kind?: string }).kind))) return studentDraftLine(draft);
  const d = draft as { kind?: string; title?: string; content?: unknown; description?: unknown };
  const body =
    d.kind === "document" && typeof d.content === "string"
      ? d.content
      : d.kind === "activity" && typeof d.description === "string"
        ? d.description
        : "";
  if (!body.trim()) return "";
  // 웹 앱(앱·게임)은 머리 줄만 적는다. HTML은 서버가 이 대화에 저장된 초안에서 읽어 턴 자료로 싣고, 고치기는
  // 웹 앱 도구가 한다(backend alter/core/webApp.js). 기록에 HTML 전체를 실어 모델이 다시 쓰게 하던 것은 걷어냈다(2026-12-19).
  if (d.kind === "document" && webDocFromDraft(d as { title?: string; content?: string; docType?: string })) {
    const version = Number((d as { version?: unknown }).version) || 1;
    return `[작성한 웹 문서「${String(d.title || "").trim()}」${version > 1 ? ` ${version}판` : ""}. 실행하는 HTML 앱. 사용자 화면의 카드에 있는 버튼: ${WEB_ACTIONS}. 코드는 이번 턴 자료에 따로 실림. ${NOT_TO_COPY}]`;
  }
  const what = d.kind === "activity" ? "활동" : "문서";
  const actions = CARD_ACTIONS[d.kind || ""] || "";
  const head = `[작성한 ${what}「${String(d.title || "").trim()}」. 사용자 화면의 카드에 있는 버튼: ${actions}. ${NOT_TO_COPY}]`;
  return `${head}\n${body.trim()}`;
};
