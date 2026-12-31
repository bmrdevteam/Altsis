import i18n from "i18n";
import type { Dispatch, SetStateAction } from "react";
import { SITE_STYLES } from "components/samples/drawSample";
import { LOOK_IDS } from "components/samples/looks";
import type { TAlterFormResponseField, TAlterPageContext } from "contexts/alterContext";
import type { TFormEvaluation } from "types/seasons";
import type { TSchoolFormArchiveField } from "types/schools";
import { deckMore } from "./DeckPrep";
import type { PrepKind } from "./draftUi";
import ImagePrep from "./ImagePrep";
import { lookMore } from "./LookPrep";
import PrepChoices, { type TPrepChoice } from "./PrepChoices";
import { BasisRow, GuidePicker, guideNames, GuidesRow, ManyOf, MoreRow, mustHaveMore, OneOf, oneOf, ShapeRow, type TBasisFiles, type TGuides, type TMore, type TOption } from "./PrepRows";
import PrepSection from "./PrepSection";
import PrepStudents, { type TPrepStudent } from "./PrepStudents";
import { sheetMore } from "./SheetPrep";
import type { TSearchSeasonScope } from "./types";
import type { TDeckPrep } from "./useDeckPrep";
import type { TImagePrep } from "./useImagePrep";
import type { TLookPrep } from "./useLookPrep";
import { pastResponsesLabel, type TPastResponses } from "./usePastResponses";
import type { TSetupPicks } from "./useSetupPicks";
import type { TSheetPrep } from "./useSheetPrep";

export const EVAL_DRAFT_MAX = 30;
export const EVAL_DRAFT_DEFAULT_BATCH = 8;

type TWriteMode = "create" | "refine";

export type SkillPrepDockProps = {
  prepKind: PrepKind;
  skillSettingsLoading: boolean;
  pageContext: TAlterPageContext | null;
  expandedGuidelineId: string | null;
  setExpandedGuidelineId: Dispatch<SetStateAction<string | null>>;
  toggleLabel: (label: string, list: string[], setList: (next: string[]) => void) => void;

  // 스킬이 함께 쓰는 것: 형태·바탕·꼭 넣을 것, 입력창의 첨부, 지침
  picks: TSetupPicks;
  files: TBasisFiles;
  guides: TGuides;
  learning: TGuides;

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
  archiveCandidateStudents: TPrepStudent[];
  archiveSelectedIds: string[];
  toggleArchiveStudentId: (id: string) => void;
  selectDefaultArchiveStudentBatch: () => void;
  selectAllArchiveCandidateStudents: () => void;
  clearArchiveStudents: () => void;

  // document
  docWriteMode: TWriteMode;
  setDocWriteMode: (v: TWriteMode) => void;

  // deck, sheet, site
  deck: TDeckPrep;
  sheet: TSheetPrep;
  siteLook: TLookPrep;
  image: TImagePrep;
  docLook: TLookPrep | null; // 스타일을 입힐 수 없는 턴이면 null
  // form-response
  formResponseWritableFields: TAlterFormResponseField[];
  formResponseWriteMode: TWriteMode;
  setFormResponseWriteMode: (v: TWriteMode) => void;
  formResponseFillEmptyOnly: boolean;
  setFormResponseFillEmptyOnly: (v: boolean) => void;
  pastResponses?: TPastResponses; // 내가 전에 낸 응답 참고(지난 응답 N건)
  formResponseTargetFieldIds: string[];
  setFormResponseTargetFieldIds: (next: string[]) => void;

  // activity
  activityWriteMode: TWriteMode;
  setActivityWriteMode: (v: TWriteMode) => void;

  // form (admin)
  formWriteMode: TWriteMode;
  setFormWriteMode: (v: TWriteMode) => void;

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

/** 학생을 고르는 줄 안의 범위: 어느 학생까지 보일지(하나)와 빈 칸만 채우기(켜고 끔) */
type TScope = { name: string; hint: string; options: TOption[]; value: string; onChange: (id: string) => void; fill: TPrepChoice };

type StudentsProps = {
  label: string;
  hint: string;
  scope: TScope;
  candidates: TPrepStudent[];
  selectedIds: string[];
  emptyText: string;
  onToggle: (id: string) => void;
  onSelectDefault: () => void;
  onSelectAll: () => void;
  onClear: () => void;
};

/** 학생 줄. 누구까지 볼지와 빈 칸만 채울지는 학생을 고르는 일이라 따로 줄을 두지 않고 이 안에 둔다. */
const StudentsRow = ({ label, hint, scope, ...pick }: StudentsProps) => {
  const n = pick.selectedIds.length;
  const people = n ? i18n.t(n === 1 ? "alter:result.peopleOne" : "alter:result.peopleMany", { n }) : "";
  return (
    <PrepSection label={label} hint={`${hint} ${scope.hint}`} required value={people && [people, scope.fill.on ? scope.fill.label : ""].filter(Boolean).join(" · ")}>
      <PrepChoices name={scope.name} items={scope.options.map((o) => ({ key: o.id, label: o.label, on: o.id === scope.value, pick: () => scope.onChange(o.id) }))} />
      <PrepChoices items={[scope.fill]} />
      <PrepStudents {...pick} max={EVAL_DRAFT_MAX} defaultBatch={EVAL_DRAFT_DEFAULT_BATCH} />
    </PrepSection>
  );
};

/** 스킬마다의 설정 줄. 펼친 설정 카드(SkillSetupCard)의 안쪽이다. 차례는 어디서나 같다: 대상, 바탕, 지침, 더 보기. */
const SkillPrepDock = (p: SkillPrepDockProps) => {
  const { prepKind, picks, files } = p;
  const guideState = { loading: p.skillSettingsLoading, opened: p.expandedGuidelineId, onOpen: (key: string) => p.setExpandedGuidelineId((cur) => (cur === key ? null : key)) };
  const guides = <GuidesRow {...p.guides} {...guideState} />;
  const basis = (more: Pick<Parameters<typeof BasisRow>[0], "hint" | "more" | "always" | "named" | "children"> = {}) => <BasisRow picks={picks} files={files} {...more} />;

  const fieldName = (field: { label: string; type?: string }) => (field.type && field.type !== "input" ? `${field.label} (${field.type})` : field.label);
  /** 「작성」: 새로 쓰거나 있는 것을 고친다 */
  const writing = (name: string, value: TWriteMode, onChange: (mode: TWriteMode) => void, refine = i18n.t("alter:prep.refine")): TMore => {
    const options = [{ id: "create", label: i18n.t("alter:prep.writeNew") }, { id: "refine", label: refine }];
    return { label: i18n.t("alter:prep.writeMode"), said: value === "refine" ? refine : "", body: oneOf(name, options, value, (id) => onChange(id as TWriteMode)) };
  };
  const webPictures = (on: boolean, pick: () => void): TPrepChoice => ({ key: "pictures", label: i18n.t("alter:prep.webPictures"), on, pick });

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
          {picks.fresh ? <ShapeRow kind={prepKind} picks={picks} /> : null}
          {basis()}
          {guides}
          <MoreRow items={[p.docLook && lookMore({ look: p.docLook, styles: LOOK_IDS, without: "none" }), writing("docWriteMode", p.docWriteMode, p.setDocWriteMode)]} />
        </>
      );

    case "deck":
      return (
        <>
          {picks.fresh ? <ShapeRow kind={prepKind} picks={picks} /> : null}
          {basis({ more: p.deck.canFind ? [webPictures(p.deck.pictures, () => p.deck.setPictures(!p.deck.pictures))] : [] })}
          {guides}
          <MoreRow items={deckMore(p.deck)} />
        </>
      );

    case "sheet":
      return (
        <>
          {picks.fresh ? <ShapeRow kind={prepKind} picks={picks} /> : null}
          {basis()}
          {guides}
          <MoreRow items={sheetMore(p.sheet)} />
        </>
      );

    case "site":
      return (
        <>
          {picks.fresh ? <ShapeRow kind={prepKind} picks={picks} /> : null}
          {basis({ more: picks.canFind ? [webPictures(picks.sitePictures, () => picks.setSitePictures(!picks.sitePictures))] : [] })}
          {guides}
          <MoreRow items={[lookMore({ look: p.siteLook, styles: SITE_STYLES })]} />
        </>
      );

    case "image":
      return <ImagePrep {...p.image} />;

    case "form": {
      const openType = p.pageContext?.pageType === "form-editor" ? p.pageContext.getForm?.()?.formType : undefined;
      return (
        <>
          {picks.fresh ? <ShapeRow kind={prepKind} picks={picks} type={openType} /> : null}
          {basis({ always: [i18n.t("alter:prep.schoolData")] })}
          {guides}
          <MoreRow items={[lookMore({ look: picks.formLook, styles: LOOK_IDS, without: "plain" }), writing("formWriteMode", p.formWriteMode, p.setFormWriteMode, i18n.t("alter:prep.partOnly"))]} />
        </>
      );
    }

    case "activity":
      return (
        <>
          <ShapeRow kind={prepKind} picks={picks} />
          {basis()}
          {guides}
          <MoreRow items={[picks.fresh && mustHaveMore(picks), writing("activityWriteMode", p.activityWriteMode, p.setActivityWriteMode)]} />
        </>
      );

    case "document-review":
      return (
        <>
          {basis({ named: guideNames(p.learning), children: p.learning.items.length ? <GuidePicker {...p.learning} {...guideState} prefix="learning-" /> : null })}
          {guides}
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
      return (
        <>
          <ManyOf
            label={i18n.t("alter:prep.cells")}
            hint={i18n.t("alter:prep.responseTargetsHint")}
            emptyText={i18n.t("alter:prep.noResponseFields")}
            also={p.formResponseFillEmptyOnly ? i18n.t("alter:prep.emptyOnly") : ""}
            items={p.formResponseWritableFields.map((field) => ({ key: field.fieldId, label: field.label || field.fieldId, on: chosen.includes(field.fieldId), pick: () => toggle(field.fieldId) }))}
          >
            <PrepChoices items={[{ label: i18n.t("alter:prep.emptyOnly"), on: p.formResponseFillEmptyOnly, pick: () => p.setFormResponseFillEmptyOnly(!p.formResponseFillEmptyOnly) }]} />
          </ManyOf>
          {basis({ more: past && past.count > 0 ? [{ key: "past", label: pastResponsesLabel(past.count), on: past.use, pick: () => past.setUse(!past.use) }] : [] })}
          {guides}
          <MoreRow items={[writing("formResponseWriteMode", p.formResponseWriteMode, p.setFormResponseWriteMode)]} />
        </>
      );
    }

    case "assessment-grade": {
      const rubrics = new Set((p.pageContext?.getAssessmentGradeContext?.()?.fields || []).flatMap((field) => field.rubrics.map(({ id }) => id))).size;
      return (
        <>
          <StudentsRow
            label={i18n.t("alter:prep.gradeTargets")}
            hint={i18n.t("alter:prep.maxStudentsSplit", { max: EVAL_DRAFT_MAX })}
            scope={{
              name: "gradeScope",
              hint: i18n.t("alter:prep.gradeScopeHint"),
              value: p.gradeScope,
              onChange: (id) => p.setGradeScope(id as "empty" | "all"),
              options: [
                { id: "empty", label: i18n.t("alter:prep.ungradedOnly") },
                { id: "all", label: i18n.t("alter:prep.allResponses") },
              ],
              fill: { label: i18n.t("alter:prep.keepGraded"), on: p.gradeFillEmptyOnly, pick: () => p.setGradeFillEmptyOnly(!p.gradeFillEmptyOnly) },
            }}
            candidates={p.gradeCandidateStudents}
            selectedIds={p.gradeSelectedIds}
            emptyText={i18n.t(p.gradeScope === "empty" ? "alter:prep.noUngraded" : "alter:prep.noResponses")}
            onToggle={p.toggleGradeStudentId}
            onSelectDefault={p.selectDefaultGradeStudentBatch}
            onSelectAll={p.selectAllGradeCandidateStudents}
            onClear={p.clearGradeStudents}
          />
          {basis({ always: rubrics ? [i18n.t(rubrics === 1 ? "alter:prep.rubricOne" : "alter:prep.rubricMany", { n: rubrics })] : [] })}
          {guides}
        </>
      );
    }

    case "syllabus":
      return (
        <>
          {basis()}
          {guides}
        </>
      );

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
            scope={{
              name: "evalScope",
              hint: i18n.t(p.evalFillEmptyOnly ? "alter:prep.evalNote" : "alter:prep.evalScopeHint"),
              value: p.evalScope,
              onChange: (id) => p.setEvalScope(id as "empty" | "all"),
              options: [
                { id: "empty", label: i18n.t("alter:prep.emptyRowsOnly") },
                { id: "all", label: i18n.t("alter:prep.allStudents") },
              ],
              fill: { label: i18n.t("alter:prep.emptyOnly"), on: p.evalFillEmptyOnly, pick: () => p.setEvalFillEmptyOnly(!p.evalFillEmptyOnly) },
            }}
            candidates={p.evalCandidateStudents}
            selectedIds={p.evalSelectedIds}
            emptyText={i18n.t(p.evalScope === "empty" ? "alter:prep.noEmptyStudents" : "alter:prep.noStudents")}
            onToggle={p.toggleStudentId}
            onSelectDefault={p.selectDefaultStudentBatch}
            onSelectAll={p.selectAllCandidateStudents}
            onClear={p.clearEvalStudents}
          />
          {basis({
            hint: i18n.t("alter:prep.evalRefHint"),
            more: p.allEvalLabels.map((label) => ({ key: label, short: label, label: p.evalTargetLabels.includes(label) ? `${label}${i18n.t("alter:prep.targetExisting")}` : label, on: p.evalContextLabels.includes(label), pick: () => p.toggleLabel(label, p.evalContextLabels, p.setEvalContextLabels) })),
          })}
          {guides}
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
            scope={{
              name: "archiveScope",
              hint: i18n.t("alter:prep.archiveScopeHint"),
              value: p.archiveScope,
              onChange: (id) => {
                p.setArchiveScope(id as "empty" | "all");
                if (id === "empty") p.setArchiveFillEmptyOnly(true);
              },
              options: [
                { id: "empty", label: i18n.t("alter:prep.emptyStudentsOnly") },
                { id: "all", label: i18n.t("alter:prep.allStudents") },
              ],
              fill: { label: i18n.t("alter:prep.emptyOnly"), on: p.archiveFillEmptyOnly, pick: () => p.setArchiveFillEmptyOnly(!p.archiveFillEmptyOnly) },
            }}
            candidates={p.archiveCandidateStudents}
            selectedIds={p.archiveSelectedIds}
            emptyText={i18n.t(p.archiveScope === "empty" ? "alter:prep.noEmptyStudents" : "alter:prep.noStudents")}
            onToggle={p.toggleArchiveStudentId}
            onSelectDefault={p.selectDefaultArchiveStudentBatch}
            onSelectAll={p.selectAllArchiveCandidateStudents}
            onClear={p.clearArchiveStudents}
          />
          {basis({
            hint: i18n.t("alter:prep.archiveRefHint"),
            more: p.archiveReferenceFields.map((field) => ({ key: field.label, label: fieldName(field), on: p.archiveContextLabels.includes(field.label), pick: () => p.toggleLabel(field.label, p.archiveContextLabels, p.setArchiveContextLabels) })),
          })}
          {guides}
          <MoreRow
            items={[{
              label: i18n.t("alter:prep.wording"),
              said: p.archiveWriteMode === "sameText" ? i18n.t("alter:prep.sameText") : "",
              body: oneOf("archiveWriteMode", [{ id: "perStudent", label: i18n.t("alter:prep.perStudent") }, { id: "sameText", label: i18n.t("alter:prep.sameText") }], p.archiveWriteMode, (id) => p.setArchiveWriteMode(id as "perStudent" | "sameText")),
            }]}
          />
        </>
      );

    default:
      return null;
  }
};

export default SkillPrepDock;
