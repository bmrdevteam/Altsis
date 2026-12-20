/**
 * 입력란 위 「AI 작업 요청」 칩(시안 화면 1·4·5). 누르면 이 화면에서 맡길 일 목록(aiTaskItems): 화면에 맞는 일
 * (이 응답 쓰기·학습계획서 쓰기·이 양식 고치기·이 화면 고치기), 새 문서·새 활동, 관리자는 새 양식 셋, 그림·웹 조사.
 * 켠 채로 보내는 말은 서버가 어느 길로도 보내기 전에 갈라 요청만 만든다(services/alterAiTask.js). 한 번 보내면 꺼진다.
 * 교사에게만, 학원 스위치 없이 보인다(2026-12-19 선생님 결정). 스킬 계획 카드가 떠 있으면 그 카드의 「AI 작업 요청」 단추를 쓰고 칩은 숨긴다(1b).
 */
import { useState } from "react";
import style from "./AiTask.module.scss";
import { AI_TASK_NAME, FORM_TYPE_LABEL, modeLabel, reviseFromDraft, TAiTaskFormType, TAiTaskMode } from "./aiTask";

type Props = {
  value: TAiTaskMode | null;
  onChange: (mode: TAiTaskMode | null) => void;
  /** 화면에 연 문서·활동을 고칠 거리로. 없으면 「이 화면 고치기」를 보이지 않는다. */
  screenSource?: () => TAiTaskMode | null;
  /** 지금 화면 종류: 응답 화면이면 「이 응답 쓰기」, 강의계획서 화면이면 「학습계획서 쓰기」. */
  pageType?: string;
  /** 양식 편집 화면이면 그 양식 종류(「이 양식 고치기」). */
  formEditorType?: string;
  /** 학교 관리자(양식은 관리자가 만든다). */
  admin?: boolean;
  student?: boolean;
  disabled?: boolean;
};

type TItem = { label: string; hint?: string; mode: () => TAiTaskMode | null };

const FORM_TYPES = Object.keys(FORM_TYPE_LABEL) as TAiTaskFormType[];

/** 이 화면에서 맡길 수 있는 일(시안 5번). 화면에 맞는 일이 먼저 온다. */
export const aiTaskItems = ({ screenSource, pageType, formEditorType, admin }: Pick<Props, "screenSource" | "pageType" | "formEditorType" | "admin">): TItem[] => {
  const items: TItem[] = [];
  if (pageType === "form-response") items.push({ label: "이 응답 쓰기", hint: "지금 연 활동", mode: () => ({ kind: "response" }) });
  if (pageType === "syllabus-edit") items.push({ label: "학습계획서 쓰기", hint: "지금 연 수업", mode: () => ({ kind: "syllabus" }) });
  const editorType = FORM_TYPES.find((t) => t === formEditorType);
  if (admin && pageType === "form-editor" && editorType) items.push({ label: "이 양식 고치기", hint: FORM_TYPE_LABEL[editorType], mode: () => ({ kind: "form", formType: editorType }) });
  const screen = screenSource?.() || null;
  if (screen) items.push({ label: "이 화면 고치기", hint: "연 문서·활동", mode: () => screen });
  items.push({ label: "새 문서", mode: () => ({ kind: "document" }) }, { label: "새 활동", mode: () => ({ kind: "activity" }) });
  if (admin && pageType !== "form-editor") for (const t of FORM_TYPES) items.push({ label: `새 ${FORM_TYPE_LABEL[t]}`, mode: () => ({ kind: "form", formType: t }) });
  items.push({ label: "그림", hint: "파일로 받아요", mode: () => ({ kind: "image" }) }, { label: "웹 조사", hint: "출처와 함께", mode: () => ({ kind: "research" }) });
  return items;
};

const ICON = (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v12M7 8l5-5 5 5" />
    <path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
  </svg>
);

const AiTaskChip = ({ value, onChange, student, disabled, ...where }: Props) => {
  const [menu, setMenu] = useState(false);
  if (student) return null;
  if (value) {
    return (
      <button type="button" className={`${style.chip} ${style.chipOn}`} aria-pressed disabled={disabled} title="다음에 보내는 말은 Alter가 쓰지 않고 AI 작업 요청이 돼요. 누르면 꺼요." onClick={() => onChange(null)}>
        {ICON}
        {modeLabel(value)} ✕
      </button>
    );
  }
  if (!menu) {
    return (
      <button type="button" className={style.chip} aria-pressed={false} aria-expanded={false} disabled={disabled} title="쓰시는 AI 앱에 일을 보내고 답변을 가져와요." onClick={() => setMenu(true)}>
        {ICON}
        {AI_TASK_NAME}
      </button>
    );
  }
  const pick = (mode: TAiTaskMode | null) => {
    setMenu(false);
    if (mode) onChange(mode);
  };
  return (
    <div className={style.menu} role="group" aria-label="AI에게 맡길 일">
      <span className={style.menuHead}>AI에게 맡길 일</span>
      {aiTaskItems(where).map((item) => (
        <button key={item.label} type="button" className={style.menuItem} disabled={disabled} onClick={() => pick(item.mode())}>
          <span>{item.label}</span>
          {item.hint ? <span className={style.menuHint}>{item.hint}</span> : null}
        </button>
      ))}
      <button type="button" className={style.menuItem} onClick={() => setMenu(false)}>
        닫기
      </button>
    </div>
  );
};

export default AiTaskChip;

/** 초안 카드 아래 「AI로 고치기」(시안 화면 4). 누르면 칩이 「고치기」로 켜지고 입력란으로 간다. */
export const AiTaskReviseButton = ({ draft, student, onPick }: { draft: unknown; student?: boolean; onPick: (mode: TAiTaskMode) => void }) => {
  const mode = student ? null : reviseFromDraft(draft);
  if (!mode) return null;
  return (
    <button type="button" className={style.revise} onClick={() => onPick(mode)}>
      {ICON}AI로 고치기
    </button>
  );
};
