import i18n from "i18n";
import DeckPrep from "./DeckPrep";
import type { TDeckPrep } from "./useDeckPrep";
import SheetPrep, { type TSheetPrep } from "./SheetPrep"; import LookPrep from "./LookPrep"; import type { TLookPrep } from "./useLookPrep"; import { SITE_STYLES } from "components/samples/drawSample"; import { LOOK_IDS } from "components/samples/looks";
import { activityFormTypes, documentDocTypes } from "./draftLabels";
import { Dispatch, SetStateAction } from "react";
import { TAlterFormResponseField, TAlterPageContext } from "contexts/alterContext";
import { TFormEvaluation } from "types/seasons";
import { TSchoolFormArchiveField } from "types/schools";
import {
  PrepKind,
} from "./draftUi";
import GuidelinePicker from "./GuidelinePicker";
import PrepChoices, { type TPrepChoice } from "./PrepChoices";
import PrepSection, { pickedText } from "./PrepSection";
import PrepStudents, { type TPrepStudent } from "./PrepStudents";
import { pastResponsesLabel, type TPastResponses } from "./usePastResponses";
import { TGuidelineItem, TSearchSeasonScope } from "./types";
import style from "../Alter.module.scss";

export const EVAL_DRAFT_MAX = 30;
export const EVAL_DRAFT_DEFAULT_BATCH = 8;

export type SkillPrepDockProps = {
  prepKind: PrepKind;
  skillSettingsLoading: boolean;
  pageContext: TAlterPageContext | null;
  expandedGuidelineId: string | null;
  setExpandedGuidelineId: Dispatch<SetStateAction<string | null>>;
  toggleLabel: (
    label: string,
    list: string[],
    setList: (next: string[]) => void
  ) => void;

  // evaluation
  teacherEditableFields: TFormEvaluation;
  allEvalLabels: string[];
  evalTargetLabels: string[];
  setEvalTargetLabels: (next: string[]) => void;
  evalContextLabels: string[];
  setEvalContextLabels: (next: string[]) => void;
  evalScope: "empty" | "all";
  setEvalScope: (v: "empty" | "all") => void;
  evalFillEmptyOnly: boolean;
  setEvalFillEmptyOnly: (v: boolean) => void;
  evalCandidateStudents: TPrepStudent[];
  evalSelectedIds: string[];
  toggleStudentId: (id: string) => void;
  selectDefaultStudentBatch: () => void;
  selectAllCandidateStudents: () => void;
  clearEvalStudents: () => void;
  evalGuidelineItems: TGuidelineItem[];
  evalSelectedGuidelineIds: string[];
  setEvalSelectedGuidelineIds: (next: string[]) => void;

  // archive
  archiveInputFields: TSchoolFormArchiveField[];
  archiveReferenceFields: TSchoolFormArchiveField[];
  archiveWriteMode: "perStudent" | "sameText";
  setArchiveWriteMode: (v: "perStudent" | "sameText") => void;
  archiveTargetLabels: string[];
  setArchiveTargetLabels: (next: string[]) => void;
  archiveContextLabels: string[];
  setArchiveContextLabels: (next: string[]) => void;
  archiveScope: "empty" | "all";
  setArchiveScope: (v: "empty" | "all") => void;
  archiveFillEmptyOnly: boolean;
  setArchiveFillEmptyOnly: (v: boolean) => void;
  archiveGuidelineItems: TGuidelineItem[];
  archiveSelectedGuidelineIds: string[];
  setArchiveSelectedGuidelineIds: (next: string[]) => void;
  archiveCandidateStudents: TPrepStudent[];
  archiveSelectedIds: string[];
  toggleArchiveStudentId: (id: string) => void;
  selectDefaultArchiveStudentBatch: () => void;
  selectAllArchiveCandidateStudents: () => void;
  clearArchiveStudents: () => void;

  // syllabus
  syllabusGuidelineItems: TGuidelineItem[];
  syllabusSelectedGuidelineIds: string[];
  setSyllabusSelectedGuidelineIds: (next: string[]) => void;

  // document
  docWriteMode: "create" | "refine";
  setDocWriteMode: (v: "create" | "refine") => void;
  docType: string;
  setDocType: (v: string) => void;
  docGuidelineItems: TGuidelineItem[];
  docSelectedGuidelineIds: string[];
  setDocSelectedGuidelineIds: (next: string[]) => void;

  // deck
  deck: TDeckPrep;
  sheet: TSheetPrep; siteLook: TLookPrep; docLook: TLookPrep | null; // 스타일을 입힐 수 없는 턴이면 null
  // document-review
  docReviewGuidelineItems: TGuidelineItem[];
  docReviewSelectedGuidelineIds: string[];
  setDocReviewSelectedGuidelineIds: (next: string[]) => void;
  docReviewLearningItems: TGuidelineItem[];
  docReviewSelectedLearningIds: string[];
  setDocReviewSelectedLearningIds: (next: string[]) => void;

  // form-response
  formResponseWritableFields: TAlterFormResponseField[];
  formResponseWriteMode: "create" | "refine";
  setFormResponseWriteMode: (v: "create" | "refine") => void;
  formResponseFillEmptyOnly: boolean;
  setFormResponseFillEmptyOnly: (v: boolean) => void;
  pastResponses?: TPastResponses; // 내가 전에 낸 응답 참고(지난 응답 N건)
  formResponseTargetFieldIds: string[];
  setFormResponseTargetFieldIds: (next: string[]) => void;
  formResponseGuidelineItems: TGuidelineItem[];
  formResponseSelectedGuidelineIds: string[];
  setFormResponseSelectedGuidelineIds: (next: string[]) => void;

  // activity
  activityWriteMode: "create" | "refine";
  setActivityWriteMode: (v: "create" | "refine") => void;
  activityFormType: string;
  setActivityFormType: (v: string) => void;
  activityGuidelineItems: TGuidelineItem[];
  activitySelectedGuidelineIds: string[];
  setActivitySelectedGuidelineIds: (next: string[]) => void;

  // form (admin)
  formWriteMode: "create" | "refine";
  setFormWriteMode: (v: "create" | "refine") => void;
  formTypeLabel: string;
  formGuidelineItems: TGuidelineItem[];
  formSelectedGuidelineIds: string[];
  setFormSelectedGuidelineIds: (next: string[]) => void;

  // grade
  gradeFillEmptyOnly: boolean;
  setGradeFillEmptyOnly: (v: boolean) => void;
  gradeScope: "empty" | "all";
  setGradeScope: (v: "empty" | "all") => void;
  gradeCandidateStudents: TPrepStudent[];
  gradeSelectedIds: string[];
  toggleGradeStudentId: (id: string) => void;
  selectDefaultGradeStudentBatch: () => void;
  selectAllGradeCandidateStudents: () => void;
  clearGradeStudents: () => void;

  // search
  searchSeasonScope: TSearchSeasonScope;
  setSearchSeasonScope: (v: TSearchSeasonScope) => void;
};

type TOption = { id: string; label: string };

/** 하나만 고르는 줄 */
const OneOf = ({ label, hint, name, options, value, onChange }: { label: string; hint?: string; name: string; options: TOption[]; value: string; onChange: (id: string) => void }) => (
  <PrepSection label={label} hint={hint} value={options.find((o) => o.id === value)?.label}>
    <PrepChoices name={name} items={options.map((o) => ({ key: o.id, label: o.label, on: o.id === value, pick: () => onChange(o.id) }))} />
  </PrepSection>
);

/** 여럿을 고르는 줄. 고를 것이 없으면 그 까닭을 적는다. */
const ManyOf = ({ label, hint, items, emptyText, required }: { label: string; hint?: string; items: TPrepChoice[]; emptyText: string; required?: boolean }) => (
  <PrepSection label={label} hint={hint} required={required && items.length > 0} value={pickedText(items.filter((item) => item.on).map((item) => item.short || item.label))}>
    {items.length ? <PrepChoices items={items} /> : <p className={style.prepText}>{emptyText}</p>}
  </PrepSection>
);

/** 범위 줄: 어느 학생까지(하나)와 빈 칸만 채우기(켜고 끔) */
const ScopeRow = ({ label, hint, name, options, value, onChange, fill }: { label: string; hint?: string; name: string; options: TOption[]; value: string; onChange: (id: string) => void; fill: TPrepChoice }) => (
  <PrepSection label={label} hint={hint} value={[options.find((o) => o.id === value)?.label, fill.on ? fill.label : ""].filter(Boolean).join(", ")}>
    <PrepChoices name={name} items={options.map((o) => ({ key: o.id, label: o.label, on: o.id === value, pick: () => onChange(o.id) }))} />
    <PrepChoices items={[fill]} />
  </PrepSection>
);

type StudentsProps = {
  label: string;
  hint: string;
  candidates: TPrepStudent[];
  selectedIds: string[];
  emptyText: string;
  onToggle: (id: string) => void;
  onSelectDefault: () => void;
  onSelectAll: () => void;
  onClear: () => void;
};

const StudentsRow = ({ label, hint, ...pick }: StudentsProps) => (
  <PrepSection label={label} hint={hint} required value={pick.selectedIds.length ? i18n.t(pick.selectedIds.length === 1 ? "alter:result.peopleOne" : "alter:result.peopleMany", { n: pick.selectedIds.length }) : ""}>
    <PrepStudents {...pick} max={EVAL_DRAFT_MAX} defaultBatch={EVAL_DRAFT_DEFAULT_BATCH} />
  </PrepSection>
);

/** 스킬마다의 설정 줄. 펼친 설정 카드(SkillSetupCard)의 안쪽이다. */
const SkillPrepDock = (p: SkillPrepDockProps) => {
  const { prepKind } = p;

  /** 지침(또는 학습정보)을 고르는 줄 */
  const guides = (hint: string, emptyText: string, items: TGuidelineItem[], picked: string[], setPicked: (next: string[]) => void, more: { label?: string; keyPrefix?: string; loadingText?: string } = {}) => (
    <PrepSection label={more.label || i18n.t("alter:prep.guidelines")} hint={hint} value={pickedText(items.filter((item) => picked.includes(item._id)).map((item) => item.title))}>
      <GuidelinePicker
        items={items}
        selectedIds={picked}
        expandedId={p.expandedGuidelineId}
        loading={p.skillSettingsLoading}
        loadingText={more.loadingText}
        expandKeyPrefix={more.keyPrefix}
        emptyText={emptyText}
        onToggleChecked={(id) => p.toggleLabel(id, picked, setPicked)}
        onToggleExpanded={(key) => p.setExpandedGuidelineId((cur) => (cur === key ? null : key))}
      />
    </PrepSection>
  );
  const fieldName = (field: { label: string; type?: string }) => (field.type && field.type !== "input" ? `${field.label} (${field.type})` : field.label);
  const writeNew = { id: "create", label: i18n.t("alter:prep.writeNew") };

  switch (prepKind) {
    case "search":
      return (
        <OneOf
          label={i18n.t("alter:prep.seasonScope")}
          hint={i18n.t("alter:prep.seasonScopeHint")}
          name="searchSeasonScope"
          value={p.searchSeasonScope === "activated" ? "activated" : "current"}
          onChange={(id) => p.setSearchSeasonScope(id === "activated" ? "activated" : "current")}
          options={[
            { id: "current", label: i18n.t("alter:prep.currentSeason") },
            { id: "activated", label: i18n.t("alter:prep.activeSeasons") },
          ]}
        />
      );

    case "document":
      return (
        <>
          <OneOf label={i18n.t("alter:prep.writeMode")} hint={i18n.t("alter:prep.docNote")} name="docWriteMode" value={p.docWriteMode} onChange={(id) => p.setDocWriteMode(id as "create" | "refine")} options={[writeNew, { id: "refine", label: i18n.t("alter:prep.refineText") }]} />
          <OneOf label={i18n.t("alter:prep.docShape")} hint={i18n.t("alter:prep.docShapeHint")} name="docType" value={p.docType} onChange={p.setDocType} options={documentDocTypes()} />
          {p.docLook ? <LookPrep look={p.docLook} styles={LOOK_IDS} without="none" /> : null}
          {guides(i18n.t("alter:prep.docGuideHint"), i18n.t("alter:prep.docGuideEmpty"), p.docGuidelineItems, p.docSelectedGuidelineIds, p.setDocSelectedGuidelineIds)}
        </>
      );

    case "deck":
      return <DeckPrep deck={p.deck} />;
    case "sheet":
      return <SheetPrep sheet={p.sheet} />;
    case "site":
      return <LookPrep look={p.siteLook} styles={SITE_STYLES} />;

    case "document-review":
      return (
        <>
          {guides(i18n.t("alter:prep.reviewGuideHint"), i18n.t("alter:prep.reviewGuideEmpty"), p.docReviewGuidelineItems, p.docReviewSelectedGuidelineIds, p.setDocReviewSelectedGuidelineIds, { label: i18n.t("alter:prep.reviewGuidelines") })}
          {guides(i18n.t("alter:prep.learningHint"), i18n.t("alter:prep.learningEmpty"), p.docReviewLearningItems, p.docReviewSelectedLearningIds, p.setDocReviewSelectedLearningIds, {
            label: i18n.t("alter:guide.learning"),
            keyPrefix: "learning-",
            loadingText: i18n.t("alter:prep.learningLoading"),
          })}
        </>
      );

    case "form-response": {
      const all = p.formResponseWritableFields.map((field) => field.fieldId);
      // 빈 목록은 「모두」라는 뜻이다(화면을 연 직후).
      const chosen = p.formResponseTargetFieldIds.length ? p.formResponseTargetFieldIds : all;
      const toggle = (id: string) => {
        const next = chosen.includes(id) ? chosen.filter((one) => one !== id) : [...chosen, id];
        p.setFormResponseTargetFieldIds(next.length === all.length ? [] : next);
      };
      const past = p.pastResponses;
      const applied: TPrepChoice[] = [
        { label: i18n.t("alter:prep.emptyOnly"), on: p.formResponseFillEmptyOnly, pick: () => p.setFormResponseFillEmptyOnly(!p.formResponseFillEmptyOnly) },
        ...(past && past.count > 0 ? [{ key: "past", label: pastResponsesLabel(past.count), on: past.use, pick: () => past.setUse(!past.use) }] : []),
      ];
      return (
        <>
          <OneOf label={i18n.t("alter:prep.writeMode")} hint={i18n.t("alter:prep.responseModeHint")} name="formResponseWriteMode" value={p.formResponseWriteMode} onChange={(id) => p.setFormResponseWriteMode(id as "create" | "refine")} options={[writeNew, { id: "refine", label: i18n.t("alter:prep.fillOrRefine") }]} />
          <ManyOf
            label={i18n.t("alter:prep.targets")}
            hint={i18n.t("alter:prep.responseTargetsHint")}
            emptyText={i18n.t("alter:prep.noResponseFields")}
            items={p.formResponseWritableFields.map((field) => ({ key: field.fieldId, label: field.label || field.fieldId, on: chosen.includes(field.fieldId), pick: () => toggle(field.fieldId) }))}
          />
          <ManyOf label={i18n.t("alter:prep.applyMode")} items={applied} emptyText="" />
          {guides(i18n.t("alter:prep.responseGuideHint"), i18n.t("alter:prep.responseGuideEmpty"), p.formResponseGuidelineItems, p.formResponseSelectedGuidelineIds, p.setFormResponseSelectedGuidelineIds)}
        </>
      );
    }

    case "activity":
      return (
        <>
          <OneOf label={i18n.t("alter:prep.writeMode")} hint={i18n.t("alter:prep.activityNote")} name="activityWriteMode" value={p.activityWriteMode} onChange={(id) => p.setActivityWriteMode(id as "create" | "refine")} options={[writeNew, { id: "refine", label: i18n.t("alter:prep.refineForm") }]} />
          <OneOf label={i18n.t("alter:prep.activityShape")} hint={i18n.t("alter:prep.activityShapeHint")} name="activityFormType" value={p.activityFormType} onChange={p.setActivityFormType} options={activityFormTypes()} />
          {guides(i18n.t("alter:prep.activityGuideHint"), i18n.t("alter:prep.activityGuideEmpty"), p.activityGuidelineItems, p.activitySelectedGuidelineIds, p.setActivitySelectedGuidelineIds)}
        </>
      );

    case "form":
      return (
        <>
          <OneOf label={i18n.t("alter:prep.writeMode")} hint={i18n.t(p.pageContext?.applyFormDraft ? "alter:prep.formNoteEditor" : "alter:prep.formNoteNew")} name="formWriteMode" value={p.formWriteMode} onChange={(id) => p.setFormWriteMode(id as "create" | "refine")} options={[writeNew, { id: "refine", label: i18n.t("alter:prep.partOnly") }]} />
          <PrepSection label={i18n.t("alter:prep.formType")} hint={i18n.t("alter:prep.formTypeHint")} value={p.formTypeLabel || i18n.t("alter:aiTask.kind.form")}>
            {null}
          </PrepSection>
          {guides(i18n.t("alter:prep.formGuideHint"), i18n.t("alter:prep.formGuideEmpty"), p.formGuidelineItems, p.formSelectedGuidelineIds, p.setFormSelectedGuidelineIds)}
        </>
      );

    case "assessment-grade":
      return (
        <>
          <ScopeRow
            label={i18n.t("alter:prep.scope")}
            hint={i18n.t("alter:prep.gradeScopeHint")}
            name="gradeScope"
            value={p.gradeScope}
            onChange={(id) => p.setGradeScope(id as "empty" | "all")}
            options={[
              { id: "empty", label: i18n.t("alter:prep.ungradedOnly") },
              { id: "all", label: i18n.t("alter:prep.allResponses") },
            ]}
            fill={{ label: i18n.t("alter:prep.keepGraded"), on: p.gradeFillEmptyOnly, pick: () => p.setGradeFillEmptyOnly(!p.gradeFillEmptyOnly) }}
          />
          <StudentsRow
            label={i18n.t("alter:prep.gradeTargets")}
            hint={i18n.t("alter:prep.maxStudentsSplit", { max: EVAL_DRAFT_MAX })}
            candidates={p.gradeCandidateStudents}
            selectedIds={p.gradeSelectedIds}
            emptyText={i18n.t(p.gradeScope === "empty" ? "alter:prep.noUngraded" : "alter:prep.noResponses")}
            onToggle={p.toggleGradeStudentId}
            onSelectDefault={p.selectDefaultGradeStudentBatch}
            onSelectAll={p.selectAllGradeCandidateStudents}
            onClear={p.clearGradeStudents}
          />
        </>
      );

    case "syllabus":
      return guides(i18n.t("alter:prep.syllabusGuideHint"), i18n.t("alter:prep.syllabusGuideEmpty"), p.syllabusGuidelineItems, p.syllabusSelectedGuidelineIds, p.setSyllabusSelectedGuidelineIds);

    case "evaluation":
      return (
        <>
          <ManyOf
            label={i18n.t("alter:prep.targets")}
            required
            emptyText={i18n.t("alter:prep.noEvalItems")}
            items={p.teacherEditableFields.map((field) => ({ key: field.label, label: fieldName(field), on: p.evalTargetLabels.includes(field.label), pick: () => p.toggleLabel(field.label, p.evalTargetLabels, p.setEvalTargetLabels) }))}
          />
          <StudentsRow
            label={i18n.t("alter:prep.pickStudents")}
            hint={i18n.t("alter:prep.maxStudentsSplit", { max: EVAL_DRAFT_MAX })}
            candidates={p.evalCandidateStudents}
            selectedIds={p.evalSelectedIds}
            emptyText={i18n.t(p.evalScope === "empty" ? "alter:prep.noEmptyStudents" : "alter:prep.noStudents")}
            onToggle={p.toggleStudentId}
            onSelectDefault={p.selectDefaultStudentBatch}
            onSelectAll={p.selectAllCandidateStudents}
            onClear={p.clearEvalStudents}
          />
          <ManyOf
            label={i18n.t("alter:prep.references")}
            hint={i18n.t("alter:prep.evalRefHint")}
            emptyText={i18n.t("alter:prep.noReferences")}
            items={p.allEvalLabels.map((label) => ({ key: label, short: label, label: p.evalTargetLabels.includes(label) ? `${label}${i18n.t("alter:prep.targetExisting")}` : label, on: p.evalContextLabels.includes(label), pick: () => p.toggleLabel(label, p.evalContextLabels, p.setEvalContextLabels) }))}
          />
          <ScopeRow
            label={i18n.t("alter:prep.scope")}
            hint={i18n.t(p.evalFillEmptyOnly ? "alter:prep.evalNote" : "alter:prep.evalScopeHint")}
            name="evalScope"
            value={p.evalScope}
            onChange={(id) => p.setEvalScope(id as "empty" | "all")}
            options={[
              { id: "empty", label: i18n.t("alter:prep.emptyRowsOnly") },
              { id: "all", label: i18n.t("alter:prep.allStudents") },
            ]}
            fill={{ label: i18n.t("alter:prep.emptyOnly"), on: p.evalFillEmptyOnly, pick: () => p.setEvalFillEmptyOnly(!p.evalFillEmptyOnly) }}
          />
          {guides(i18n.t("alter:prep.evalGuideHint"), i18n.t("alter:prep.evalGuideEmpty"), p.evalGuidelineItems, p.evalSelectedGuidelineIds, p.setEvalSelectedGuidelineIds)}
        </>
      );

    case "archive":
      return (
        <>
          <ManyOf
            label={i18n.t("alter:prep.targets")}
            required
            emptyText={i18n.t("alter:prep.noTextItems")}
            items={p.archiveInputFields.map(({ label }) => ({ label, on: p.archiveTargetLabels.includes(label), pick: () => p.toggleLabel(label, p.archiveTargetLabels, p.setArchiveTargetLabels) }))}
          />
          <StudentsRow
            label={i18n.t("alter:prep.pickStudents")}
            hint={i18n.t("alter:prep.maxStudents", { max: EVAL_DRAFT_MAX })}
            candidates={p.archiveCandidateStudents}
            selectedIds={p.archiveSelectedIds}
            emptyText={i18n.t(p.archiveScope === "empty" ? "alter:prep.noEmptyStudents" : "alter:prep.noStudents")}
            onToggle={p.toggleArchiveStudentId}
            onSelectDefault={p.selectDefaultArchiveStudentBatch}
            onSelectAll={p.selectAllArchiveCandidateStudents}
            onClear={p.clearArchiveStudents}
          />
          <OneOf
            label={i18n.t("alter:prep.writeMode")}
            hint={i18n.t("alter:prep.archiveNote")}
            name="archiveWriteMode"
            value={p.archiveWriteMode}
            onChange={(id) => p.setArchiveWriteMode(id as "perStudent" | "sameText")}
            options={[
              { id: "perStudent", label: i18n.t("alter:prep.perStudent") },
              { id: "sameText", label: i18n.t("alter:prep.sameText") },
            ]}
          />
          <ManyOf
            label={i18n.t("alter:prep.references")}
            hint={i18n.t("alter:prep.archiveRefHint")}
            emptyText={i18n.t("alter:prep.noReferences")}
            items={p.archiveReferenceFields.map((field) => ({ key: field.label, label: fieldName(field), on: p.archiveContextLabels.includes(field.label), pick: () => p.toggleLabel(field.label, p.archiveContextLabels, p.setArchiveContextLabels) }))}
          />
          <ScopeRow
            label={i18n.t("alter:prep.scope")}
            hint={i18n.t("alter:prep.archiveScopeHint")}
            name="archiveScope"
            value={p.archiveScope}
            onChange={(id) => {
              p.setArchiveScope(id as "empty" | "all");
              if (id === "empty") p.setArchiveFillEmptyOnly(true);
            }}
            options={[
              { id: "empty", label: i18n.t("alter:prep.emptyStudentsOnly") },
              { id: "all", label: i18n.t("alter:prep.allStudents") },
            ]}
            fill={{ label: i18n.t("alter:prep.emptyOnly"), on: p.archiveFillEmptyOnly, pick: () => p.setArchiveFillEmptyOnly(!p.archiveFillEmptyOnly) }}
          />
          {guides(i18n.t("alter:prep.archiveGuideHint"), i18n.t("alter:prep.archiveGuideEmpty"), p.archiveGuidelineItems, p.archiveSelectedGuidelineIds, p.setArchiveSelectedGuidelineIds)}
        </>
      );

    default:
      return null;
  }
};

export default SkillPrepDock;
