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
import PrepHintRow from "./PrepHintRow";
import PrepSection from "./PrepSection";
import PastResponsesRow, { type TPastResponses } from "./PastResponsesRow";
import { TGuidelineItem, TSearchSeasonScope } from "./types";
import style from "../Alter.module.scss";

export const EVAL_DRAFT_MAX = 30;
export const EVAL_DRAFT_DEFAULT_BATCH = 8;

type StudentCandidate = {
  studentId: string;
  studentName: string;
  studentGrade: string;
  caption?: string;
};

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
  evalCandidateStudents: StudentCandidate[];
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
  archiveCandidateStudents: StudentCandidate[];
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
  gradeCandidateStudents: StudentCandidate[];
  gradeSelectedIds: string[];
  toggleGradeStudentId: (id: string) => void;
  selectDefaultGradeStudentBatch: () => void;
  selectAllGradeCandidateStudents: () => void;
  clearGradeStudents: () => void;

  // search
  searchSeasonScope: TSearchSeasonScope;
  setSearchSeasonScope: (v: TSearchSeasonScope) => void;
};

const RadioList = ({
  name,
  options,
  value,
  onChange,
}: {
  name: string;
  options: Array<{ id: string; label: string }>;
  value: string;
  onChange: (id: string) => void;
}) => (
  <div className={style.refList}>
    {options.map((t) => (
      <label key={t.id} className={style.refRow}>
        <input
          type="radio"
          name={name}
          checked={value === t.id}
          onChange={() => onChange(t.id)}
        />
        <span>{t.label}</span>
      </label>
    ))}
  </div>
);

const StudentPicker = ({
  candidates,
  selectedIds,
  scopeEmpty,
  emptyText,
  onToggle,
  onSelectDefault,
  onSelectAll,
  onClear,
}: {
  candidates: StudentCandidate[];
  selectedIds: string[];
  scopeEmpty: boolean;
  emptyText?: string;
  onToggle: (id: string) => void;
  onSelectDefault: () => void;
  onSelectAll: () => void;
  onClear: () => void;
}) => {
  if (candidates.length === 0) {
    return (
      <p className={style.prepText}>
        {emptyText ||
          (scopeEmpty
            ? i18n.t("alter:prep.noEmptyStudents")
            : i18n.t("alter:prep.noStudents"))}
      </p>
    );
  }
  return (
    <>
      <div className={style.prepActions}>
        <button
          type="button"
          className={style.prepActionBtn}
          onClick={onSelectDefault}
        >
          {i18n.t("alter:prep.defaultBatch", { n: EVAL_DRAFT_DEFAULT_BATCH })}
        </button>
        <button
          type="button"
          className={style.prepActionBtn}
          onClick={onSelectAll}
        >
          {candidates.length > EVAL_DRAFT_MAX ? i18n.t("alter:prep.allMax", { max: EVAL_DRAFT_MAX }) : i18n.t("alter:prep.all")}
        </button>
        <button type="button" className={style.prepActionBtn} onClick={onClear}>
          {i18n.t("alter:prep.clear")}
        </button>
      </div>
      <div className={`${style.refList} ${style.refListScroll}`}>
        {candidates.map((student) => {
          const checked = selectedIds.includes(student.studentId);
          const atLimit = !checked && selectedIds.length >= EVAL_DRAFT_MAX;
          const detail =
            student.caption !== undefined
              ? student.caption
              : student.studentId;
          return (
            <label key={student.studentId} className={style.refRow}>
              <input
                type="checkbox"
                checked={checked}
                disabled={atLimit}
                onChange={() => onToggle(student.studentId)}
              />
              <span>
                {student.studentGrade ? `${student.studentGrade} · ` : ""}
                {student.studentName || i18n.t("alter:prep.noName")}
                {detail ? (
                  <span className={style.prepMuted}> ({detail})</span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
      <p className={style.prepText}>
        {candidates.length > selectedIds.length
          ? i18n.t("alter:prep.selectedOf", { n: selectedIds.length, total: candidates.length })
          : i18n.t("alter:prep.selected", { n: selectedIds.length })}
      </p>
    </>
  );
};

const SkillPrepDock = (p: SkillPrepDockProps) => {
  const { prepKind } = p;
  if (!prepKind) return null;

  if (prepKind === "search") {
    return (
      <>
        <PrepSection
          label={i18n.t("alter:prep.seasonScope")}
          hint={i18n.t("alter:prep.seasonScopeHint")}
        >
          <RadioList
            name="searchSeasonScope"
            value={
              p.searchSeasonScope === "activated" ? "activated" : "current"
            }
            onChange={(id) =>
              p.setSearchSeasonScope(id === "activated" ? "activated" : "current")
            }
            options={[
              { id: "current", label: i18n.t("alter:prep.currentSeason") },
              { id: "activated", label: i18n.t("alter:prep.activeSeasons") },
            ]}
          />
        </PrepSection>
        <PrepHintRow text={i18n.t("alter:prep.searchHint")} />
      </>
    );
  }

  if (prepKind === "document") {
    return (
      <>
        <PrepSection label={i18n.t("alter:prep.writeMode")}>
          <RadioList
            name="docWriteMode"
            value={p.docWriteMode}
            onChange={(id) => p.setDocWriteMode(id as "create" | "refine")}
            options={[
              { id: "create", label: i18n.t("alter:prep.writeNew") },
              { id: "refine", label: i18n.t("alter:prep.refineText") },
            ]}
          />
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.docShape")}
          hint={i18n.t("alter:prep.docShapeHint")}
        >
          <RadioList
            name="docType"
            value={p.docType}
            onChange={p.setDocType}
            options={documentDocTypes()}
          />
        </PrepSection> {p.docLook && <LookPrep look={p.docLook} styles={LOOK_IDS} without="none" />}
        <PrepSection
          label={i18n.t("alter:prep.guidelines")}
          hint={i18n.t("alter:prep.docGuideHint")}
        >
          <GuidelinePicker
            items={p.docGuidelineItems}
            selectedIds={p.docSelectedGuidelineIds}
            expandedId={p.expandedGuidelineId}
            loading={p.skillSettingsLoading}
            emptyText={i18n.t("alter:prep.docGuideEmpty")}
            onToggleChecked={(id) =>
              p.toggleLabel(
                id,
                p.docSelectedGuidelineIds,
                p.setDocSelectedGuidelineIds
              )
            }
            onToggleExpanded={(key) =>
              p.setExpandedGuidelineId((cur) => (cur === key ? null : key))
            }
          />
        </PrepSection>
        <PrepHintRow text={i18n.t("alter:prep.docNote")} />
      </>
    );
  }

  if (prepKind === "deck") return <DeckPrep deck={p.deck} />;
  if (prepKind === "sheet") return <SheetPrep sheet={p.sheet} />; if (prepKind === "site") return <LookPrep look={p.siteLook} styles={SITE_STYLES} />;

  if (prepKind === "document-review") {
    return (
      <>
        <PrepSection
          label={i18n.t("alter:prep.reviewGuidelines")}
          hint={i18n.t("alter:prep.reviewGuideHint")}
        >
          <GuidelinePicker
            items={p.docReviewGuidelineItems}
            selectedIds={p.docReviewSelectedGuidelineIds}
            expandedId={p.expandedGuidelineId}
            loading={p.skillSettingsLoading}
            scroll
            emptyText={i18n.t("alter:prep.reviewGuideEmpty")}
            onToggleChecked={(id) =>
              p.toggleLabel(
                id,
                p.docReviewSelectedGuidelineIds,
                p.setDocReviewSelectedGuidelineIds
              )
            }
            onToggleExpanded={(key) =>
              p.setExpandedGuidelineId((cur) => (cur === key ? null : key))
            }
          />
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:guide.learning")}
          hint={i18n.t("alter:prep.learningHint")}
        >
          <GuidelinePicker
            items={p.docReviewLearningItems}
            selectedIds={p.docReviewSelectedLearningIds}
            expandedId={p.expandedGuidelineId}
            loading={p.skillSettingsLoading}
            loadingText={i18n.t("alter:prep.learningLoading")}
            scroll
            expandKeyPrefix="learning-"
            emptyText={i18n.t("alter:prep.learningEmpty")}
            onToggleChecked={(id) =>
              p.toggleLabel(
                id,
                p.docReviewSelectedLearningIds,
                p.setDocReviewSelectedLearningIds
              )
            }
            onToggleExpanded={(key) =>
              p.setExpandedGuidelineId((cur) => (cur === key ? null : key))
            }
          />
        </PrepSection>
        <PrepHintRow text={i18n.t("alter:prep.reviewNote")} />
      </>
    );
  }

  if (prepKind === "form-response") {
    return (
      <>
        <PrepSection
          label={i18n.t("alter:prep.writeMode")}
          hint={i18n.t("alter:prep.responseModeHint")}
        >
          <RadioList
            name="formResponseWriteMode"
            value={p.formResponseWriteMode}
            onChange={(id) =>
              p.setFormResponseWriteMode(id as "create" | "refine")
            }
            options={[
              { id: "create", label: i18n.t("alter:prep.writeNew") },
              {
                id: "refine",
                label: i18n.t("alter:prep.fillOrRefine"),
              },
            ]}
          />
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.targets")}
          hint={i18n.t("alter:prep.responseTargetsHint")}
        >
          {p.formResponseWritableFields.length === 0 ? (
            <p className={style.prepText}>{i18n.t("alter:prep.noResponseFields")}</p>
          ) : (
            <div className={style.refList}>
              {p.formResponseWritableFields.map((f) => (
                <label key={f.fieldId} className={style.refRow}>
                  <input
                    type="checkbox"
                    checked={
                      p.formResponseTargetFieldIds.length === 0 ||
                      p.formResponseTargetFieldIds.includes(f.fieldId)
                    }
                    onChange={() => {
                      const allIds = p.formResponseWritableFields.map(
                        (x) => x.fieldId
                      );
                      const current =
                        p.formResponseTargetFieldIds.length === 0
                          ? allIds
                          : p.formResponseTargetFieldIds;
                      const next = current.includes(f.fieldId)
                        ? current.filter((id) => id !== f.fieldId)
                        : [...current, f.fieldId];
                      p.setFormResponseTargetFieldIds(
                        next.length === allIds.length ? [] : next
                      );
                    }}
                  />
                  <span>
                    {f.label || f.fieldId}
                    <span className={style.prepMuted}> · {f.type}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </PrepSection>
        <PrepSection label={i18n.t("alter:prep.applyMode")}>
          <div className={style.refList}>
            <label className={style.refRow}>
              <input
                type="checkbox"
                checked={p.formResponseFillEmptyOnly}
                onChange={(e) => p.setFormResponseFillEmptyOnly(e.target.checked)}
              />
              <span>{i18n.t("alter:prep.emptyOnly")}</span>
            </label>
            <PastResponsesRow past={p.pastResponses} />
          </div>
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.guidelines")}
          hint={i18n.t("alter:prep.responseGuideHint")}
        >
          <GuidelinePicker
            items={p.formResponseGuidelineItems}
            selectedIds={p.formResponseSelectedGuidelineIds}
            expandedId={p.expandedGuidelineId}
            loading={p.skillSettingsLoading}
            emptyText={i18n.t("alter:prep.responseGuideEmpty")}
            onToggleChecked={(id) => p.toggleLabel(id, p.formResponseSelectedGuidelineIds, p.setFormResponseSelectedGuidelineIds)}
            onToggleExpanded={(key) =>
              p.setExpandedGuidelineId((cur) => (cur === key ? null : key))
            }
          />
        </PrepSection>
        <PrepHintRow text={i18n.t("alter:prep.responseNote")} />
      </>
    );
  }

  if (prepKind === "activity") {
    return (
      <>
        <PrepSection label={i18n.t("alter:prep.writeMode")}>
          <RadioList
            name="activityWriteMode"
            value={p.activityWriteMode}
            onChange={(id) =>
              p.setActivityWriteMode(id as "create" | "refine")
            }
            options={[
              { id: "create", label: i18n.t("alter:prep.writeNew") },
              { id: "refine", label: i18n.t("alter:prep.refineForm") },
            ]}
          />
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.activityShape")}
          hint={i18n.t("alter:prep.activityShapeHint")}
        >
          <RadioList
            name="activityFormType"
            value={p.activityFormType}
            onChange={p.setActivityFormType}
            options={activityFormTypes()}
          />
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.guidelines")}
          hint={i18n.t("alter:prep.activityGuideHint")}
        >
          <GuidelinePicker
            items={p.activityGuidelineItems}
            selectedIds={p.activitySelectedGuidelineIds}
            expandedId={p.expandedGuidelineId}
            loading={p.skillSettingsLoading}
            emptyText={i18n.t("alter:prep.activityGuideEmpty")}
            onToggleChecked={(id) =>
              p.toggleLabel(
                id,
                p.activitySelectedGuidelineIds,
                p.setActivitySelectedGuidelineIds
              )
            }
            onToggleExpanded={(key) =>
              p.setExpandedGuidelineId((cur) => (cur === key ? null : key))
            }
          />
        </PrepSection>
        <PrepHintRow text={i18n.t("alter:prep.activityNote")} />
      </>
    );
  }

  if (prepKind === "form") {
    const canApply = !!p.pageContext?.applyFormDraft;
    return (
      <>
        <PrepSection label={i18n.t("alter:prep.writeMode")}>
          <RadioList
            name="formWriteMode"
            value={p.formWriteMode}
            onChange={(id) => p.setFormWriteMode(id as "create" | "refine")}
            options={[
              { id: "create", label: i18n.t("alter:prep.writeNew") },
              { id: "refine", label: i18n.t("alter:prep.partOnly") },
            ]}
          />
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.formType")}
          hint={i18n.t("alter:prep.formTypeHint")}
        >
          <p className={style.prepText}>{p.formTypeLabel || i18n.t("alter:aiTask.kind.form")}</p>
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.guidelines")}
          hint={i18n.t("alter:prep.formGuideHint")}
        >
          <GuidelinePicker
            items={p.formGuidelineItems}
            selectedIds={p.formSelectedGuidelineIds}
            expandedId={p.expandedGuidelineId}
            loading={p.skillSettingsLoading}
            emptyText={i18n.t("alter:prep.formGuideEmpty")}
            onToggleChecked={(id) =>
              p.toggleLabel(
                id,
                p.formSelectedGuidelineIds,
                p.setFormSelectedGuidelineIds
              )
            }
            onToggleExpanded={(key) =>
              p.setExpandedGuidelineId((cur) => (cur === key ? null : key))
            }
          />
        </PrepSection>
        <PrepHintRow
          text={
            canApply
              ? i18n.t("alter:prep.formNoteEditor")
              : i18n.t("alter:prep.formNoteNew")
          }
        />
      </>
    );
  }

  if (prepKind === "assessment-grade") {
    return (
      <>
        <PrepSection
          label={i18n.t("alter:prep.scope")}
          hint={i18n.t("alter:prep.gradeScopeHint")}
        >
          <div className={style.refList}>
            <label className={style.refRow}>
              <input
                type="radio"
                name="gradeScope"
                checked={p.gradeScope === "empty"}
                onChange={() => p.setGradeScope("empty")}
              />
              <span>{i18n.t("alter:prep.ungradedOnly")}</span>
            </label>
            <label className={style.refRow}>
              <input
                type="radio"
                name="gradeScope"
                checked={p.gradeScope === "all"}
                onChange={() => p.setGradeScope("all")}
              />
              <span>{i18n.t("alter:prep.allResponses")}</span>
            </label>
            <label className={style.refRow}>
              <input
                type="checkbox"
                checked={p.gradeFillEmptyOnly}
                onChange={(e) => p.setGradeFillEmptyOnly(e.target.checked)}
              />
              <span>{i18n.t("alter:prep.keepGraded")}</span>
            </label>
          </div>
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.gradeTargets")}
          hint={i18n.t("alter:prep.maxStudentsSplit", { max: EVAL_DRAFT_MAX })}
        >
          <StudentPicker
            candidates={p.gradeCandidateStudents}
            selectedIds={p.gradeSelectedIds}
            scopeEmpty={p.gradeScope === "empty"}
            emptyText={
              p.gradeScope === "empty"
                ? i18n.t("alter:prep.noUngraded")
                : i18n.t("alter:prep.noResponses")
            }
            onToggle={p.toggleGradeStudentId}
            onSelectDefault={p.selectDefaultGradeStudentBatch}
            onSelectAll={p.selectAllGradeCandidateStudents}
            onClear={p.clearGradeStudents}
          />
        </PrepSection>
        <PrepHintRow text={i18n.t("alter:prep.gradeNote")} />
      </>
    );
  }

  if (prepKind === "syllabus") {
    return (
      <>
        <PrepSection
          label={i18n.t("alter:prep.guidelines")}
          hint={i18n.t("alter:prep.syllabusGuideHint")}
        >
          <GuidelinePicker
            items={p.syllabusGuidelineItems}
            selectedIds={p.syllabusSelectedGuidelineIds}
            expandedId={p.expandedGuidelineId}
            loading={p.skillSettingsLoading}
            scroll
            emptyText={i18n.t("alter:prep.syllabusGuideEmpty")}
            onToggleChecked={(id) =>
              p.toggleLabel(
                id,
                p.syllabusSelectedGuidelineIds,
                p.setSyllabusSelectedGuidelineIds
              )
            }
            onToggleExpanded={(key) =>
              p.setExpandedGuidelineId((cur) => (cur === key ? null : key))
            }
          />
        </PrepSection>
        <PrepHintRow text={i18n.t("alter:prep.syllabusNote")} />
      </>
    );
  }

  if (prepKind === "evaluation") {
    return (
      <>
        <PrepSection label={i18n.t("alter:prep.targets")}>
          {p.teacherEditableFields.length === 0 ? (
            <p className={style.prepText}>
              {i18n.t("alter:prep.noEvalItems")}
            </p>
          ) : (
            <div className={style.refList}>
              {p.teacherEditableFields.map((field) => (
                <label key={field.label} className={style.refRow}>
                  <input
                    type="checkbox"
                    checked={p.evalTargetLabels.includes(field.label)}
                    onChange={() =>
                      p.toggleLabel(
                        field.label,
                        p.evalTargetLabels,
                        p.setEvalTargetLabels
                      )
                    }
                  />
                  <span>
                    {field.label}
                    {field.type !== "input" ? ` (${field.type})` : ""}
                  </span>
                </label>
              ))}
            </div>
          )}
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.references")}
          hint={i18n.t("alter:prep.evalRefHint")}
        >
          {p.allEvalLabels.length === 0 ? (
            <p className={style.prepText}>{i18n.t("alter:prep.noReferences")}</p>
          ) : (
            <div className={style.refList}>
              {p.allEvalLabels.map((label) => {
                const isTarget = p.evalTargetLabels.includes(label);
                return (
                  <label key={label} className={style.refRow}>
                    <input
                      type="checkbox"
                      checked={p.evalContextLabels.includes(label)}
                      onChange={() =>
                        p.toggleLabel(
                          label,
                          p.evalContextLabels,
                          p.setEvalContextLabels
                        )
                      }
                    />
                    <span>
                      {label}
                      {isTarget ? i18n.t("alter:prep.targetExisting") : ""}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.scope")}
          hint={
            !p.evalFillEmptyOnly
              ? i18n.t("alter:prep.evalScopeHint")
              : undefined
          }
        >
          <div className={style.refList}>
            <label className={style.refRow}>
              <input
                type="radio"
                name="evalScope"
                checked={p.evalScope === "empty"}
                onChange={() => p.setEvalScope("empty")}
              />
              <span>{i18n.t("alter:prep.emptyRowsOnly")}</span>
            </label>
            <label className={style.refRow}>
              <input
                type="radio"
                name="evalScope"
                checked={p.evalScope === "all"}
                onChange={() => p.setEvalScope("all")}
              />
              <span>{i18n.t("alter:prep.allStudents")}</span>
            </label>
            <label className={style.refRow}>
              <input
                type="checkbox"
                checked={p.evalFillEmptyOnly}
                onChange={(e) => p.setEvalFillEmptyOnly(e.target.checked)}
              />
              <span>{i18n.t("alter:prep.emptyOnly")}</span>
            </label>
          </div>
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.pickStudents")}
          hint={i18n.t("alter:prep.maxStudentsSplit", { max: EVAL_DRAFT_MAX })}
        >
          <StudentPicker
            candidates={p.evalCandidateStudents}
            selectedIds={p.evalSelectedIds}
            scopeEmpty={p.evalScope === "empty"}
            onToggle={p.toggleStudentId}
            onSelectDefault={p.selectDefaultStudentBatch}
            onSelectAll={p.selectAllCandidateStudents}
            onClear={p.clearEvalStudents}
          />
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.guidelines")}
          hint={i18n.t("alter:prep.evalGuideHint")}
        >
          <GuidelinePicker
            items={p.evalGuidelineItems}
            selectedIds={p.evalSelectedGuidelineIds}
            expandedId={p.expandedGuidelineId}
            loading={p.skillSettingsLoading}
            emptyText={i18n.t("alter:prep.evalGuideEmpty")}
            onToggleChecked={(id) =>
              p.toggleLabel(
                id,
                p.evalSelectedGuidelineIds,
                p.setEvalSelectedGuidelineIds
              )
            }
            onToggleExpanded={(key) =>
              p.setExpandedGuidelineId((cur) => (cur === key ? null : key))
            }
          />
        </PrepSection>
        <PrepHintRow text={i18n.t("alter:prep.evalNote")} />
      </>
    );
  }

  if (prepKind === "archive") {
    return (
      <>
        <PrepSection label={i18n.t("alter:prep.writeMode")}>
          <RadioList
            name="archiveWriteMode"
            value={p.archiveWriteMode}
            onChange={(id) =>
              p.setArchiveWriteMode(id as "perStudent" | "sameText")
            }
            options={[
              { id: "perStudent", label: i18n.t("alter:prep.perStudent") },
              { id: "sameText", label: i18n.t("alter:prep.sameText") },
            ]}
          />
        </PrepSection>
        <PrepSection label={i18n.t("alter:prep.targets")}>
          {p.archiveInputFields.length === 0 ? (
            <p className={style.prepText}>
              {i18n.t("alter:prep.noTextItems")}
            </p>
          ) : (
            <div className={style.refList}>
              {p.archiveInputFields.map((field) => (
                <label key={field.label} className={style.refRow}>
                  <input
                    type="checkbox"
                    checked={p.archiveTargetLabels.includes(field.label)}
                    onChange={() =>
                      p.toggleLabel(
                        field.label,
                        p.archiveTargetLabels,
                        p.setArchiveTargetLabels
                      )
                    }
                  />
                  <span>{field.label}</span>
                </label>
              ))}
            </div>
          )}
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.references")}
          hint={i18n.t("alter:prep.archiveRefHint")}
        >
          {p.archiveReferenceFields.length === 0 ? (
            <p className={style.prepText}>{i18n.t("alter:prep.noReferences")}</p>
          ) : (
            <div className={style.refList}>
              {p.archiveReferenceFields.map((field) => {
                const isTarget = p.archiveTargetLabels.includes(field.label);
                return (
                  <label key={field.label} className={style.refRow}>
                    <input
                      type="checkbox"
                      checked={p.archiveContextLabels.includes(field.label)}
                      onChange={() =>
                        p.toggleLabel(
                          field.label,
                          p.archiveContextLabels,
                          p.setArchiveContextLabels
                        )
                      }
                    />
                    <span>
                      {field.label}
                      {field.type !== "input" ? ` (${field.type})` : ""}
                      {isTarget ? i18n.t("alter:prep.targetExisting") : ""}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.guidelines")}
          hint={i18n.t("alter:prep.archiveGuideHint")}
        >
          <GuidelinePicker
            items={p.archiveGuidelineItems}
            selectedIds={p.archiveSelectedGuidelineIds}
            expandedId={p.expandedGuidelineId}
            loading={p.skillSettingsLoading}
            emptyText={i18n.t("alter:prep.archiveGuideEmpty")}
            onToggleChecked={(id) =>
              p.toggleLabel(
                id,
                p.archiveSelectedGuidelineIds,
                p.setArchiveSelectedGuidelineIds
              )
            }
            onToggleExpanded={(key) =>
              p.setExpandedGuidelineId((cur) => (cur === key ? null : key))
            }
          />
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.scope")}
          hint={i18n.t("alter:prep.archiveScopeHint")}
        >
          <div className={style.refList}>
            <label className={style.refRow}>
              <input
                type="radio"
                name="archiveScope"
                checked={p.archiveScope === "empty"}
                onChange={() => {
                  p.setArchiveScope("empty");
                  p.setArchiveFillEmptyOnly(true);
                }}
              />
              <span>{i18n.t("alter:prep.emptyStudentsOnly")}</span>
            </label>
            <label className={style.refRow}>
              <input
                type="radio"
                name="archiveScope"
                checked={p.archiveScope === "all"}
                onChange={() => p.setArchiveScope("all")}
              />
              <span>{i18n.t("alter:prep.allStudents")}</span>
            </label>
            <label className={style.refRow}>
              <input
                type="checkbox"
                checked={p.archiveFillEmptyOnly}
                onChange={(e) => p.setArchiveFillEmptyOnly(e.target.checked)}
              />
              <span>{i18n.t("alter:prep.emptyOnly")}</span>
            </label>
          </div>
        </PrepSection>
        <PrepSection
          label={i18n.t("alter:prep.pickStudents")}
          hint={i18n.t("alter:prep.maxStudents", { max: EVAL_DRAFT_MAX })}
        >
          <StudentPicker
            candidates={p.archiveCandidateStudents}
            selectedIds={p.archiveSelectedIds}
            scopeEmpty={p.archiveScope === "empty"}
            onToggle={p.toggleArchiveStudentId}
            onSelectDefault={p.selectDefaultArchiveStudentBatch}
            onSelectAll={p.selectAllArchiveCandidateStudents}
            onClear={p.clearArchiveStudents}
          />
        </PrepSection>
        <PrepHintRow text={i18n.t("alter:prep.archiveNote")} />
      </>
    );
  }

  return null;
};

export default SkillPrepDock;
