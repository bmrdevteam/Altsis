import { summarizeFileCellValue } from "editor/functions/fileCell";
import { useEffect, useRef } from "react";
import { useAlter } from "contexts/alterContext";
import {
  extractSyllabusChoiceFields,
  extractSyllabusInputFields,
  readSyllabusChoiceText,
} from "utils/syllabusAiFields";
import {
  clipText,
  finalizeChatSnapshot,
} from "utils/alterChatSnapshot";
import { COURSE_BASIC_KEYS, type TCourseTime } from "utils/courseBasicsDraft";

type Params = {
  label: string;
  subject: string[];
  classTitle: string;
  getCurrentInfo: () => Record<string, any>;
  onApplyInfo: (next: Record<string, any>) => void;
  formSyllabus: any;
  /** 강의계획서 밖의 개설 칸(수업명·학점·시간·강의실·정원). 화면 값 그대로 Alter에 보인다(#807). */
  getBasics?: () => Record<string, string>;
  /** 새 수업을 여는 화면의 지금 개설 칸 값(수업명·교과·시간·강의실·수강정원). 넘기면 「수업」 스킬이 이 칸들도 채운다. 수정 화면은 넘기지 않는다. */
  getNewCourse?: () => Record<string, string>;
  /** 초안의 수업 개설 칸(수업명·교과·수강정원)을 화면 입력에 넣는다(#907). 없으면 그 칸은 건너뛴다. */
  onApplyBasics?: (basics: Record<string, string>, time?: TCourseTime[]) => { applied: number; skipped: number };
};

/**
 * 수업 개설/수정 화면에서 Navbar Alter에 강의계획서 문맥을 등록한다.
 */
const useRegisterAlterSyllabus = (params: Params) => {
  const { registerPageContext } = useAlter();
  const subjectKey = params.subject.join("/");
  const getCurrentInfoRef = useRef(params.getCurrentInfo);
  const onApplyInfoRef = useRef(params.onApplyInfo);
  const getBasicsRef = useRef(params.getBasics);
  const onApplyBasicsRef = useRef(params.onApplyBasics);
  onApplyBasicsRef.current = params.onApplyBasics;
  const getNewCourseRef = useRef(params.getNewCourse);
  getNewCourseRef.current = params.getNewCourse;
  getCurrentInfoRef.current = params.getCurrentInfo;
  getBasicsRef.current = params.getBasics;
  onApplyInfoRef.current = params.onApplyInfo;

  useEffect(() => {
    return registerPageContext({
      pageType: "syllabus-edit",
      label: params.label,
      subject: params.subject,
      classTitle: params.classTitle,
      getCurrentInfo: () => getCurrentInfoRef.current() || {},
      getNewCourse: () => getNewCourseRef.current?.(),
      getChatSnapshot: (opts) => {
        const info = getCurrentInfoRef.current() || {};
        const fields = extractSyllabusInputFields(params.formSyllabus);
        const itemFields: Record<string, string> = {};
        for (const f of fields) {
          const key = f.id || f.name;
          const val = info[key] ?? (f.name ? info[f.name] : undefined);
          const clipped = clipText(val, 500);
          if (clipped) itemFields[f.name || key] = clipped;
        }
        // 고르는 칸은 저장 값(option value)이 아니라 화면 글로, 칸 이름을 붙여 넣는다(#728).
        // 빈 칸은 값이 없어 목록에서 빠졌고, 모델은 빠진 칸을 몰라 "비어 있는 칸"을 일부만 댔다(#807).
        // 화면의 모든 칸 이름을 보고 빈 칸을 따로 적는다.
        const empty: string[] = [];
        for (const f of fields) {
          if (!itemFields[f.name || f.id || ""]) empty.push(f.name || f.id);
        }
        const choiceIds = new Set<string>();
        for (const f of extractSyllabusChoiceFields(params.formSyllabus)) {
          choiceIds.add(f.id);
          const text = clipText(readSyllabusChoiceText(info, f), 500);
          if (text) itemFields[f.name] = text;
          else empty.push(f.name);
        }
        const basics: Record<string, string> = {
          교과: params.subject.join(" > "),
          ...(getBasicsRef.current?.() || {}),
        };
        const basicFields: Record<string, string> = {};
        for (const [k, v] of Object.entries(basics)) {
          const text = clipText(v, 300);
          if (text && !/^0+$/.test(String(v).trim())) basicFields[k] = text;
          else empty.unshift(k);
        }
        for (const [k, v] of Object.entries(info)) {
          if (itemFields[k] != null || choiceIds.has(k)) continue;
          const clipped = clipText(summarizeFileCellValue(v) ?? v, 500);
          if (clipped) itemFields[k] = clipped;
        }
        return finalizeChatSnapshot(
          {
            summary: `강의계획서 작성 중 — ${params.classTitle || "(수업명 미입력)"}`,
            items: [
              {
                title: params.classTitle || params.label || "강의계획서",
                fields: {
                  ...basicFields,
                  ...itemFields,
                  ...(empty.length
                    ? { "비어 있는 칸(0 포함)": empty.filter(Boolean).join(", ") }
                    : {}),
                },
              },
            ],
            totalCount: 1,
          },
          { dataExpand: opts?.dataExpand }
        );
      },
      formSyllabus: params.formSyllabus,
      applyFieldSuggestion: (fieldLabel, suggestion) => {
        const fields = extractSyllabusInputFields(params.formSyllabus);
        const meta = fields.find(
          (f) => f.name === fieldLabel || f.id === fieldLabel
        );
        const key = meta?.id || fieldLabel;
        const next = { ...getCurrentInfoRef.current(), [key]: suggestion };
        if (meta?.name && meta.name !== key && meta.name in next) {
          delete next[meta.name];
        }
        onApplyInfoRef.current(next);
      },
      applyInfoDraft: (values, courseTime) => {
        const fields = extractSyllabusInputFields(params.formSyllabus);
        const choices = extractSyllabusChoiceFields(params.formSyllabus);
        const current = { ...getCurrentInfoRef.current() };
        let applied = 0;
        let skipped = 0;
        const basics: Record<string, string> = {};
        for (const [fieldLabel, raw] of Object.entries(values || {})) {
          const value = String(raw ?? "").trim();
          if (!value) {
            skipped += 1;
            continue;
          }
          // 수업 개설 칸은 강의계획서 info가 아니라 화면 입력이다. info에 넣지 않는다.
          // 양식에 같은 이름의 칸(「강의실」)이 있으면 그 칸이다.
          if ((COURSE_BASIC_KEYS as readonly string[]).includes(fieldLabel) && !fields.some((f) => f.name === fieldLabel)) {
            basics[fieldLabel] = value;
            continue;
          }
          // 고르는 칸은 선택지 글을 그 선택지의 value로 바꿔 넣는다. 선택지에 없으면 넣지 않는다(#732).
          const choice = choices.find(
            (f) => f.name === fieldLabel || f.id === fieldLabel
          );
          if (choice) {
            const option = choice.options.find(
              (o) => o.text === value || o.value === value
            );
            if (!option) {
              skipped += 1;
              continue;
            }
            current[choice.id] = option.value;
            if (choice.name !== choice.id && choice.name in current) {
              delete current[choice.name];
            }
            applied += 1;
            continue;
          }
          const meta = fields.find(
            (f) => f.name === fieldLabel || f.id === fieldLabel
          );
          const key = meta?.id || fieldLabel;
          current[key] = value;
          if (meta?.name && meta.name !== key && meta.name in current) {
            delete current[meta.name];
          }
          applied += 1;
        }
        if (applied > 0) onApplyInfoRef.current(current);
        if (Object.keys(basics).length) {
          const done = onApplyBasicsRef.current?.(basics, courseTime);
          applied += done?.applied ?? 0;
          skipped += done ? done.skipped : Object.keys(basics).length;
        }
        return { applied, skipped };
      },
      suggestedSkills: ["syllabus-draft", "chat"],
    });
  }, [
    params.label,
    subjectKey,
    params.classTitle,
    params.formSyllabus,
    params.subject,
    registerPageContext,
  ]);
};

export default useRegisterAlterSyllabus;
