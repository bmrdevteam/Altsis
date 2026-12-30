import i18n from "i18n";
import { confirmCancelEnrollment } from "../../confirmCancelEnrollment";
/**
 * @file Mentoring Course View
 * @page 멘토링 수업 상세페이지
 *
 * @author jessie129j <jessie129j@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 *
 * IN MAINTENANCE
 *
 * -------------------------------------------------------
 *
 * IN DEVELOPMENT
 *
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 *
 * NOTES
 *
 * @version 1.0
 *
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";
import { isSchoolManager } from "utils/schoolManager";
import { printPage } from "utils/printArea";
import {
  buildMentorEvaluationColumns,
  isCourseMentor,
  isTeacherTextField,
  isTextColumnField,
  resolveFormEvaluation,
} from "utils/evaluationForm";
import style from "style/pages/courses/course.module.scss";

import _ from "lodash";
import EditorParser from "editor/EditorParser";
import Divider from "components/divider/Divider";
import Button from "components/button/Button";

import MentoringTable, { TTableHeader } from "pages/courses/table/MentoringTable";
import EvaluationFileCell from "pages/courses/evaluation/EvaluationFileCell";
import { TFileCellItem } from "editor/functions/fileCell";
import useNarrow from "hooks/useNarrow";
import { createKeyedQueue } from "utils/keyedQueue";
import { changedEvaluation } from "utils/evaluationChanges";
import Popup from "components/popup/Popup";
import Loading from "components/loading/Loading";
import Svg from "assets/svg/Svg";
import Tab from "components/tab/Tab";

import EnrollBulkPopup from "./EnrollBulkPopup";
import UsersTab from "./UsersTab";
import EvaluationToolbar from "./EvaluationToolbar";
import SyllabusBoardCreatePanel from "./SyllabusBoardCreatePanel";
import useSyllabusAltBoard from "./useSyllabusAltBoard";
import ImportEvaluationFromBoardPopup from "./ImportEvaluationFromBoardPopup";
import ImportEvaluationFromCsvPopup from "./ImportEvaluationFromCsvPopup";
import useDriveEnabled from "components/drive/useDriveEnabled";
import { courseBoardTabs } from "../courseBoardTabs";
import { ownEnrollmentPath } from "pages/courses/ownEnrollmentPath";
import { canReadRoster } from "pages/courses/rosterAccess";
import { COURSE_LIST_TAB, COURSE_TAB, courseListPath, courseTab, courseTabOfHash, isLegacyRecordsTab } from "pages/courses/courseTabKeys";
import { courseEvaluationAlterLabel, courseUserAlterItem, courseUsersAlterLabel, courseUsersAlterSummary } from "pages/courses/courseAlterText";
import { BOARD_TAB } from "utils/boardTabs";
import useAltBoardBadges from "pages/boards/altBoard/useAltBoardBadges";
import { getMyAltBoardRole } from "pages/boards/altBoard/formAccess";
import BoardManagePopup from "pages/boards/popup/BoardManage";
import BoardDuplicateFlow from "pages/boards/popup/BoardDuplicateFlow";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import Progress from "components/progress/Progress";
import CourseMetaInfo, { ConfirmedStatus } from "pages/courses/view/CourseMetaInfo";
import CourseCoverImage, {
  courseColorStyle,
} from "pages/courses/view/CourseCoverImage";
import { TFormEvaluation } from "types/seasons";
import {
  applyEvaluationCsvToEnrollments,
  buildEvaluationCsv,
} from "utils/evaluationCsv";
import { takeEvalDraft } from "utils/alterPendingEvalDraft";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import useRegisterAlterEvaluation from "hooks/useRegisterAlterEvaluation";
import useRegisterAlterSyllabusView from "hooks/useRegisterAlterSyllabusView";
import useRegisterAlterSnapshot from "hooks/useRegisterAlterSnapshot";
import { TAlterChatSnapshot } from "utils/alterChatSnapshot";

/** 칸 너비는 평가 항목 이름으로 기억해, 같은 항목을 쓰는 수업에서 함께 쓴다 */
const EVAL_WIDTHS_KEY = "courseEval.widths";

const evalColumnsStorageKey = (syllabusId: string) =>
  `courseEval.columns.${syllabusId}`;

type Props = {};

const CoursePid = (props: Props) => {
  const { pid } = useParams<"pid">();
  const { currentSeason, currentUser, currentRegistration, currentSchool } = useAuth();
  const { SeasonAPI, SyllabusAPI, EnrollmentAPI } = useAPIv2();
  const navigate = useAppNavigate();
  const location = useLocation();

  const [isLoadingSyllabus, setIsLoadingSyllabus] = useState<boolean>(false);
  const [syllabus, setSyllabus] = useState<any>();

  const [confirmedStatus, setConfirmedStatus] =
    useState<ConfirmedStatus>("notConfirmed");
  const [confirmStatusPopupActive, setConfirmStatusPopupActive] =
    useState<boolean>(false);

  const [isEnrollmentsLoading, setIsEnrollmentsLoading] =
    useState<boolean>(false);
  const [enrollmentList, setEnrollmentList] = useState<any[]>([]);
  const enrollmentListRef = useRef<any[]>([]);
  /** 수강마다 서버에 있는 평가. 저장할 때 이것과 달라진 항목만 보낸다. */
  const savedEvaluationsRef = useRef(new Map<string, Record<string, unknown>>());
  const queueSave = useRef(createKeyedQueue()).current;
  const isNarrow = useNarrow();
  const pidRef = useRef(pid);
  pidRef.current = pid;
  const [isChecked, setIsChecked] = useState<boolean>(false);

  const [enrollBulkPopupActive, setEnrollBulkPopupActive] =
    useState<boolean>(false);

  const [formEvaluationHeader, setFormEvaluationHeader] = useState<any[]>([]);
  const [fieldEvaluationList, setFieldEvaluationList] = useState<any[]>([]);
  const [evalKeyword, setEvalKeyword] = useState("");
  const [visibleEvalKeys, setVisibleEvalKeys] = useState<Set<string>>(
    () => new Set()
  );

  const [isMentor, setIsMentor] = useState<boolean>(false);
  const rosterReadable = canReadRoster(isMentor, currentRegistration?.role);

  const [statusPopupActive, setStatusPopupActive] = useState<boolean>(false);
  const [ratio, setRatio] = useState<number>(0);
  const [loadedPid, setLoadedPid] = useState(pid);
  if (pid !== loadedPid) {
    setLoadedPid(pid);
    setSyllabus(undefined);
    setEnrollmentList([]);
    enrollmentListRef.current = [];
    setIsLoadingSyllabus(true);
    setIsEnrollmentsLoading(false);
  }

  const boardFeatureEnabled = currentSchool?.boardEnabled !== false && currentSchool?.academyFeatures?.boardEnabled !== false;

  const {
    altBoard,
    isLoading: isAltBoardLoading,
    isCreating: isAltBoardCreating,
    isSyncing: isAltBoardSyncing,
    createBoard,
    syncBoard,
    reloadBoard,
  } = useSyllabusAltBoard(boardFeatureEnabled ? pid : undefined);

  const [showBoardManagePopup, setShowBoardManagePopup] = useState(false);
  const [showBoardDuplicateFlow, setShowBoardDuplicateFlow] = useState(false);
  const [showImportEvalPopup, setShowImportEvalPopup] = useState(false);
  const [showImportCsvPopup, setShowImportCsvPopup] = useState(false);

  const canManageAltBoard = (() => {
    if (!altBoard || !currentUser) return false;
    if (
      currentUser.auth === "admin" ||
      isSchoolManager(currentUser, altBoard.school || altBoard.schoolId || currentSchool?._id)
    ) {
      return true;
    }
    if (altBoard.creator && altBoard.creator === currentUser._id) return true;
    if (isMentor) return true;
    return false;
  })();

  const driveEnabled = useDriveEnabled();
  const isChatEnabled =
    !!altBoard &&
    currentSchool?.chatEnabled !== false &&
    currentSchool?.academyFeatures?.chatEnabled !== false &&
    altBoard.chatEnabled !== false;

  const activeCourseTab = courseTabOfHash(location.hash);

  const { badges: boardTabBadges, markChatRead, refresh: refreshBoardBadges } =
    useAltBoardBadges(altBoard, {
      chatEnabled: isChatEnabled,
      activeTab: activeCourseTab,
    });

  // 구 해시 #보드·#기록 → 연결 여부에 따라 활동 또는 보드(생성)
  useEffect(() => {
    if (activeCourseTab !== COURSE_TAB.board && !isLegacyRecordsTab(activeCourseTab)) return;
    if (isAltBoardLoading) return;
    if (altBoard || isLegacyRecordsTab(activeCourseTab)) {
      navigate(`${location.pathname}${location.search}#${BOARD_TAB.activities}`, { replace: true });
    }
  }, [
    activeCourseTab,
    altBoard,
    isAltBoardLoading,
    location.pathname,
    location.search,
    navigate,
  ]);

  const persistVisibleEvalKeys = (keys: Set<string>) => {
    if (!pid) return;
    try {
      localStorage.setItem(
        evalColumnsStorageKey(pid),
        JSON.stringify(Array.from(keys))
      );
    } catch {
      /* ignore */
    }
  };

  const allEvalColumnKeys = useMemo(
    () =>
      formEvaluationHeader
        .map((h) => h.key)
        .filter((k): k is string => typeof k === "string" && !!k),
    [formEvaluationHeader]
  );

  // 평가 열 보기 설정 복원
  useEffect(() => {
    if (!pid || allEvalColumnKeys.length === 0) return;
    try {
      const raw = localStorage.getItem(evalColumnsStorageKey(pid));
      if (raw) {
        const saved = JSON.parse(raw) as string[];
        const next = new Set(
          saved.filter((k) => allEvalColumnKeys.includes(k))
        );
        setVisibleEvalKeys(
          next.size > 0 ? next : new Set(allEvalColumnKeys)
        );
      } else {
        setVisibleEvalKeys(new Set(allEvalColumnKeys));
      }
    } catch {
      setVisibleEvalKeys(new Set(allEvalColumnKeys));
    }
  }, [pid, allEvalColumnKeys]);

  const effectiveVisibleEvalKeys = useMemo(() => {
    if (allEvalColumnKeys.length === 0) return new Set<string>();
    if (visibleEvalKeys.size === 0) return new Set(allEvalColumnKeys);
    const next = new Set(
      Array.from(visibleEvalKeys).filter((k) =>
        allEvalColumnKeys.includes(k)
      )
    );
    return next.size > 0 ? next : new Set(allEvalColumnKeys);
  }, [visibleEvalKeys, allEvalColumnKeys]);

  const filteredEnrollments = useMemo(() => {
    const kw = evalKeyword.trim().toLowerCase();
    if (!kw) return enrollmentList;
    return enrollmentList.filter((row) => {
      const parts: string[] = [
        String(row.studentName ?? ""),
        String(row.studentId ?? ""),
        String(row.studentGrade ?? ""),
      ];
      for (const [key, value] of Object.entries(row)) {
        if (key.startsWith("evaluation.") && value != null) {
          parts.push(String(value));
        }
      }
      return parts.join(" ").toLowerCase().includes(kw);
    });
  }, [enrollmentList, evalKeyword]);

  /**
   * 표에 넘길 줄. 표는 값을 납작하게 펴서 들고 있다가 통째로 돌려주므로, 파일 목록은 빼고 준다.
   * 파일 칸은 EvaluationFileCell이 enrollmentListRef에서 직접 읽는다.
   */
  const evaluationRows = useMemo(() => {
    const labels = formEvaluationHeader.filter((h) => h.type === "file").map((h) => h.text);
    if (labels.length === 0) return filteredEnrollments;
    return filteredEnrollments.map((row) => ({ ...row, evaluation: _.omit(row.evaluation, labels) }));
  }, [filteredEnrollments, formEvaluationHeader]);

  /**
   * 필터된 테이블 행을 _id 기준으로 원본 enrollmentList에 병합.
   * 쓰는 중(render false)에는 ref에만 넣는다: 그릴 값을 바꾸면 표가 그 사본으로 칸을 다시 만들어, 그 사이 쓴 글자가 빠졌다(#2526).
   */
  const mergeEnrollmentRowsById = (rows: any[], render = true) => {
    const byId = new Map(rows.map((r) => [r._id, r]));
    const next = enrollmentListRef.current.map((orig) => {
      const updated = byId.get(orig._id);
      if (!updated) return orig;
      const { tableRowIndex: _filteredIndex, ...rest } = updated;
      return { ...orig, ...rest, tableRowIndex: orig.tableRowIndex };
    });
    enrollmentListRef.current = next;
    if (render) setEnrollmentList([...next]);
  };

  /**
   * 고친 항목만 저장한다. 무엇을 고쳤는지는 앞의 저장이 끝난 뒤에 견준다:
   * 저장하는 사이 값을 되돌렸으면 되돌린 값도 보내야 한다.
   */
  const saveEvaluation = (enrollmentId: string, evaluation: Record<string, unknown>) =>
    queueSave(enrollmentId, async () => {
      const changed = changedEvaluation(savedEvaluationsRef.current.get(enrollmentId), evaluation);
      if (_.isEmpty(changed)) return;
      await EnrollmentAPI.UEvaluation({ params: { _id: enrollmentId }, data: { evaluation: changed } });
      savedEvaluationsRef.current.set(enrollmentId, {
        ...savedEvaluationsRef.current.get(enrollmentId),
        ...changed,
      });
    });

  /** 파일 칸 하나만 저장한다. 표를 다시 그리지 않아 쓰던 글이 그대로 있다. */
  const saveEvaluationFiles = async (enrollmentId: string, label: string, items: TFileCellItem[]) => {
    await queueSave(enrollmentId, () =>
      EnrollmentAPI.UEvaluation({ params: { _id: enrollmentId }, data: { evaluation: { [label]: items } } })
    );
    enrollmentListRef.current = enrollmentListRef.current.map((row) =>
      row._id === enrollmentId ? { ...row, evaluation: { ...row.evaluation, [label]: items } } : row
    );
  };

  const evaluationOf = (row: any) => {
    const evaluation: any = {};
    for (const obj of fieldEvaluationList) evaluation[obj.text] = row[obj.key];
    return evaluation;
  };

  /** 저장 응답이 오면 보낸 값과 지금 값이 같은 줄만 저장됨으로 둔다. 그 사이 다른 칸에 쓴 글이 저장 대상에서 빠졌다(#2477). */
  const markEnrollmentSaved = (enrollmentId: string, sent: any) => {
    const same = (row: any) => JSON.stringify(evaluationOf(row)) === JSON.stringify(sent);
    const next = enrollmentListRef.current.map((row) =>
      row._id === enrollmentId && same(row) ? { ...row, isModified: false } : row
    );
    enrollmentListRef.current = next;
    setEnrollmentList([...next]);
  };

  const handleEvalColumnToggle = (key: string) => {
    setVisibleEvalKeys((prev) => {
      const base =
        prev.size === 0 ? new Set(allEvalColumnKeys) : new Set(prev);
      if (base.has(key)) base.delete(key);
      else base.add(key);
      const final =
        base.size === 0 ? new Set(allEvalColumnKeys) : base;
      persistVisibleEvalKeys(final);
      return final;
    });
  };

  const handleEvalShowAllColumns = () => {
    const all = new Set(allEvalColumnKeys);
    setVisibleEvalKeys(all);
    persistVisibleEvalKeys(all);
  };

  const handleEvalFilterReset = () => {
    setEvalKeyword("");
    handleEvalShowAllColumns();
  };

  const formEvaluationForAlter: TFormEvaluation = resolveFormEvaluation(
    currentRegistration?.formEvaluation as TFormEvaluation,
    currentSeason?.formEvaluation
  );
  const canEditEvaluation =
    !!isMentor &&
    (!!currentRegistration?.permissionEvaluationV2 ||
      isSchoolManager(currentUser, syllabus?.school || currentSchool?._id));

  const isSyllabusPlanTab =
    !activeCourseTab || activeCourseTab === COURSE_TAB.syllabus;
  const isEvaluationTab = activeCourseTab === COURSE_TAB.evaluation;
  const syllabusMatchesPid =
    !!syllabus?._id && String(syllabus._id) === String(pid ?? "");

  useRegisterAlterSyllabusView({
    enabled: syllabusMatchesPid && !isLoadingSyllabus && isSyllabusPlanTab,
    course: syllabus,
    formSyllabus: currentSeason?.formSyllabus,
  });

  // 사용자 탭: 수업 문맥이 없어 Alter가 「일반」으로 보고 「이 수업」을 되물었다(#708).
  const isUsersTab = activeCourseTab === COURSE_TAB.users;
  useRegisterAlterSnapshot({
    enabled: syllabusMatchesPid && !isLoadingSyllabus && isUsersTab,
    pageType: "course",
    label: courseUsersAlterLabel(syllabus?.classTitle),
    classTitle: syllabus?.classTitle || "",
    syllabusId: syllabus?._id || pid || "",
    getChatSnapshot: (): TAlterChatSnapshot => {
      const rows = enrollmentListRef.current || [];
      const shown = rows.slice(0, 40);
      return {
        summary: courseUsersAlterSummary(syllabus?.classTitle, rows.length, syllabus?.limit),
        items: shown.map(courseUserAlterItem),
        isPartial: rows.length > shown.length,
        totalCount: rows.length,
      };
    },
  });

  useRegisterAlterEvaluation({
    enabled:
      canEditEvaluation &&
      syllabusMatchesPid &&
      !isLoadingSyllabus &&
      isEvaluationTab,
    label: courseEvaluationAlterLabel(syllabus?.classTitle),
    classTitle: syllabus?.classTitle || "",
    syllabusId: syllabus?._id || pid || "",
    formEvaluation: formEvaluationForAlter,
    getEnrollments: () => enrollmentListRef.current,
    setEnrollments: (next) => {
      enrollmentListRef.current = next;
      setEnrollmentList([...next]);
    },
    saveRows: saveEvaluationRows,
  });

  // Alter가 평가 화면 밖에서 만든 초안을 맡겨 두고 이 화면을 열었으면 한 번 채운다(저장은 교사가).
  const [alterDraftNotice, setAlterDraftNotice] = useState("");
  useEffect(() => {
    if (!canEditEvaluation || !isEvaluationTab || !syllabusMatchesPid) return;
    if (isEnrollmentsLoading || !enrollmentListRef.current.length || !pid) return;
    const pending = takeEvalDraft(pid);
    if (!pending) return;
    const editableLabels = (formEvaluationForAlter || [])
      .filter((item) => isTeacherTextField(item))
      .map((item) => item.label);
    const result = applyEvaluationCsvToEnrollments(
      enrollmentListRef.current,
      pending.csv,
      { fillEmptyOnly: pending.fillEmptyOnly, editableLabels }
    );
    enrollmentListRef.current = result.enrollments;
    setEnrollmentList([...result.enrollments]);
    setAlterDraftNotice(
      result.applied > 0
        ? i18n.t(result.applied === 1 ? "courses:mentoring.draftFilledOne" : "courses:mentoring.draftFilledMany", { n: result.applied })
        : i18n.t("courses:mentoring.draftNone")
    );
  }, [
    canEditEvaluation,
    isEvaluationTab,
    syllabusMatchesPid,
    isEnrollmentsLoading,
    enrollmentList.length,
    pid,
  ]);

  const downloadEvaluationCsvTemplate = () => {
    const formEvaluation: TFormEvaluation = resolveFormEvaluation(
      currentRegistration?.formEvaluation as TFormEvaluation,
      currentSeason?.formEvaluation
    );
    // 화면과 동일: 읽기 전용(자기평가 등) 포함. 가져오기는 edit.teacher만 반영
    const downloadLabels = formEvaluation
      .filter((item) => isTextColumnField(item))
      .map((item) => item.label);

    const body = buildEvaluationCsv(enrollmentListRef.current, downloadLabels); // 쓰는 중인 글까지(#2526)
    const csv = "\uFEFF" + body;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = i18n.t("courses:mentoring.evalCsvFile", { title: syllabus?.classTitle || "evaluation" });
    link.click();
    URL.revokeObjectURL(url);
  };

  /** 고른 행의 평가를 행별 「저장」과 같은 API로 저장한다. Alter 확인 카드 「반영」이 채운 행에 쓴다(#729). */
  async function saveEvaluationRows(enrollmentIds: string[]) {
    const ids = new Set(enrollmentIds.map(String));
    const rows = enrollmentListRef.current.filter(
      (row: any) => ids.has(String(row?._id)) && row?.isModified === true
    );
    let saved = 0;
    let failed = 0;
    for (const row of rows) {
      const evaluation = evaluationOf(row);
      try {
        await saveEvaluation(row._id, evaluation);
        markEnrollmentSaved(row._id, evaluation);
        saved += 1;
      } catch (_) {
        failed += 1;
      }
    }
    return { saved, failed };
  }

  const evaluationAction = (e: any) => {
    const evaluation = evaluationOf(e);
    saveEvaluation(e._id, evaluation)
      .then(() => {
        markEnrollmentSaved(e._id, evaluation);
      })
      .catch((err: any) => {
        ALERT_ERROR(err);
      });
  };

  const metaItems = () => {
    const items = [];
    if (currentSeason?.subjects?.label) {
      items.push({
        label: _.join(currentSeason.subjects.label, "/"),
        value: _.join(syllabus.subject, "/"),
      });
    }
    items.push(
      { label: i18n.t("courses:meta.classroom"), value: syllabus.classroom || i18n.t("courses:c.none") },
      {
        label: i18n.t("courses:meta.time"),
        value: _.join(
          syllabus?.time.map((timeBlock: any) => timeBlock.label),
          ", "
        ),
      },
      { label: i18n.t("courses:meta.point"), value: String(syllabus.point) },
      {
        label: i18n.t("courses:meta.countLimit"),
        value: `${enrollmentList.length}/${syllabus.limit}`,
      },
      { label: i18n.t("courses:meta.owner"), value: syllabus.userName },
      {
        label: i18n.t("courses:meta.teacher"),
        value: _.join(
          syllabus.teachers?.map((teacher: any) => teacher.userName),
          ", "
        ),
      }
    );
    return items;
  };

  const onClickRemoveHandler = async (e: any) => {
    const enrollmentsToRemove = _.filter(enrollmentListRef.current, {
      tableRowChecked: true,
    });

    if (enrollmentsToRemove.length === 0) return;
    if (!confirmCancelEnrollment(enrollmentsToRemove.length)) return;
    setRatio(0);
    setStatusPopupActive(true);

    for (let i = 0; i < enrollmentsToRemove.length; i++) {
      try {
        await EnrollmentAPI.DEnrollment({
          params: {
            _id: enrollmentsToRemove[i]._id,
          },
        });
      } catch (err) {
      } finally {
        setRatio((i + 1) / enrollmentsToRemove.length);
      }
    }
  };

  useEffect(() => {
    if (
      currentUser?._id &&
      currentSeason?.formEvaluation &&
      currentRegistration &&
      pid
    ) {
      setIsLoadingSyllabus(true);
    }
    return () => {};
  }, [currentUser, currentSeason, currentRegistration, pid]);

  useEffect(() => {
    if (isLoadingSyllabus && pid) {
      const requestedPid = pid;
      let cancelled = false;
      SyllabusAPI.RSyllabus({ params: { _id: requestedPid } })
        .then(({ syllabus }) => {
          if (cancelled || pidRef.current !== requestedPid) return;
          if (String(syllabus?._id ?? "") !== String(requestedPid)) return;
          if (syllabus.season !== currentSeason?._id) {
            navigate("/courses/list", { replace: true });
          }

          setSyllabus(syllabus);

          // is this syllabus fully confirmed?
          // 학교·아카데미 관리자는 담당 교사로 등록되지 않아도 평가를 연다.
          const teachers = Array.isArray(syllabus?.teachers)
            ? syllabus.teachers
            : [];
          let confirmedCnt = 0;
          for (const teacher of teachers) {
            if (teacher.confirmed) {
              confirmedCnt += 1;
            }
          }
          const isMentorLocal = isCourseMentor(
            currentUser,
            syllabus,
            currentSchool?._id
          );
          setConfirmedStatus(
            confirmedCnt === 0
              ? "notConfirmed"
              : confirmedCnt === teachers.length
              ? "fullyConfirmed"
              : "semiConfirmed"
          );
          setIsMentor(isMentorLocal);
          setIsEnrollmentsLoading(true);

          return SeasonAPI.RSeason({ params: { _id: syllabus.season } })
            .then(({ season }) => season)
            .catch(() => ({
              formEvaluation: currentSeason?.formEvaluation,
            }))
            .then((season) => {
              if (cancelled || pidRef.current !== requestedPid) return;
              const formEvaluation = resolveFormEvaluation(
                currentRegistration?.formEvaluation as TFormEvaluation,
                season?.formEvaluation || currentSeason?.formEvaluation
              );
              const canEdit = !!(
                isMentorLocal &&
                (currentRegistration?.permissionEvaluationV2 ||
                  isSchoolManager(
                    currentUser,
                    syllabus.school || currentSchool?._id
                  ))
              );
              const _formEvaluationHeader = buildMentorEvaluationColumns(
                formEvaluation,
                canEdit
              );
              setFieldEvaluationList(
                _formEvaluationHeader
                  // 파일 칸은 올리자마자 따로 저장한다(saveEvaluationFiles)
                  .filter((column) => column.type !== "text" && column.type !== "file")
                  .map((column) => ({ text: column.text, key: column.key }))
              );
              setFormEvaluationHeader(_formEvaluationHeader);
            });
        })
        .then(() => {
          if (cancelled || pidRef.current !== requestedPid) return;
          setIsLoadingSyllabus(false);
        })
        .catch((err) => {
          if (cancelled || pidRef.current !== requestedPid) return;
          ALERT_ERROR(err);
          navigate("/courses");
        });
      return () => {
        cancelled = true;
      };
    }
    return () => {};
  }, [isLoadingSyllabus, pid]);

  useEffect(() => {
    if (!isEnrollmentsLoading || !pid) return;
    if (!rosterReadable) return setIsEnrollmentsLoading(false);
    const requestedPid = pid;
    let cancelled = false;
    const fetchEnrollments = isMentor
      ? EnrollmentAPI.REnrollmentsWithEvaluation({
          query: { syllabus: requestedPid },
        })
      : EnrollmentAPI.REnrollments({
          query: { syllabus: requestedPid },
        });

    fetchEnrollments
      .then(({ enrollments }: any) => {
        if (cancelled || pidRef.current !== requestedPid) return;
        // 담당·관리자가 아닌 수강생은 평가 탭이 있는 수강 화면으로(#2734)
        const ownPath = isMentor ? null : ownEnrollmentPath(enrollments ?? [], currentUser?._id, location.hash);
        if (ownPath) return navigate(ownPath, { replace: true });
        const list = (Array.isArray(enrollments) ? enrollments : []).map(
          (enrollment: any) => {
            return { ...enrollment, isModified: false };
          }
        );
        savedEvaluationsRef.current = new Map(list.map((row: any) => [row._id, row.evaluation ?? {}]));
        setEnrollmentList(list);
        enrollmentListRef.current = list;
      })
      .catch((err) => {
        if (cancelled || pidRef.current !== requestedPid) return;
        ALERT_ERROR(err);
        setEnrollmentList([]);
        enrollmentListRef.current = [];
      })
      .finally(() => {
        if (cancelled || pidRef.current !== requestedPid) return;
        setIsEnrollmentsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isEnrollmentsLoading, pid, isMentor, rosterReadable]);

  // Alter가 확인 카드로 강의계획서 세부 항목을 저장하면(save_syllabus_info) 계획서를 다시 읽는다.
  useEffect(() => onAlterRefresh("syllabus", () => setIsLoadingSyllabus(true)), []);

  // Alter가 확인 카드로 평가 칸을 저장하면(save_course_evaluations) 열린 평가 표를 다시 읽는다.
  // 화면에서 고치고 아직 저장하지 않은 줄이 있으면 덮지 않게 다시 읽지 않는다.
  useEffect(
    () =>
      onAlterRefresh("evaluations", () => {
        if (enrollmentListRef.current.some((row: any) => row?.isModified === true)) return;
        setIsEnrollmentsLoading(true);
      }),
    []
  );

  const studentListHeader = (): TTableHeader[] => {
    const header: TTableHeader[] = [];
    if (currentRegistration?.permissionEnrollmentV2 && isMentor) {
      header.push({
        text: "checkbox",
        key: "checkbox",
        type: "checkbox",
        width: "48px",
      });
    }
    header.push(
      {
        text: "No",
        type: "text",
        key: "tableRowIndex",
        width: "48px",
        textAlign: "center",
      },
      {
        text: i18n.t("courses:c.grade"),
        key: "studentGrade",
        type: "text",
        textAlign: "center",
        whiteSpace: "pre",
      },
      {
        text: i18n.t("courses:c.name"),
        key: "studentName",
        type: "text",
        textAlign: "center",
        whiteSpace: "pre",
      },
      {
        text: "ID",
        key: "studentId",
        type: "text",
        textAlign: "center",
        whiteSpace: "pre",
      },
    );
    return header;
  };

  /** 이름이 같은 학생이 있을 때만 휴대폰의 이름 아래에 ID를 적는다 */
  const sharedNames = useMemo(() => {
    const counts = _.countBy(enrollmentList, "studentName");
    return new Set(Object.keys(counts).filter((name) => counts[name] > 1));
  }, [enrollmentList]);

  /** 휴대폰: 학년·이름·ID를 한 칸에 모아, 옆으로 밀어도 누구의 줄인지 보이게 한다 */
  const narrowStudentHeader: TTableHeader = {
    text: i18n.t("courses:c.name"),
    key: "studentName",
    type: "custom",
    textAlign: "center",
    width: "76px",
    sticky: true,
    render: (row) => (
      <div className={style.eval_student}>
        {row.studentName}
        <small>{row.studentGrade}</small>
        {sharedNames.has(row.studentName) && <small>{row.studentId}</small>}
      </div>
    ),
  };

  const wideStudentHeader: TTableHeader[] = [
    {
      text: i18n.t("courses:c.grade"),
      key: "studentGrade",
      type: "text",
      textAlign: "center",
      whiteSpace: "pre",
      width: "72px",
    },
    {
      text: i18n.t("courses:c.name"),
      key: "studentName",
      type: "custom",
      textAlign: "center",
      width: "88px",
      sticky: true,
      render: (row) => row.studentName,
    },
    {
      text: "ID",
      key: "studentId",
      type: "text",
      textAlign: "center",
      width: "120px",
    },
  ];

  const evaluationColumnHeader = (column: any): TTableHeader =>
    column.type === "file"
      ? {
          text: column.text,
          key: column.key,
          type: "custom",
          render: ({ _id }) => (
            <EvaluationFileCell
              key={_id}
              enrollmentId={_id}
              label={column.text}
              value={enrollmentListRef.current.find((one) => one._id === _id)?.evaluation?.[column.text]}
              onSave={column.editable ? (items) => saveEvaluationFiles(_id, column.text, items) : undefined}
            />
          ),
        }
      : column;

  const evaluationHeader = (): TTableHeader[] => {
    const header: TTableHeader[] = [
      ...(isNarrow ? [narrowStudentHeader] : wideStudentHeader),
      // 평가 항목 열은 width를 두지 않아 남은 가로 공간을 가져감
      ...formEvaluationHeader
        .filter((h) => h.key && effectiveVisibleEvalKeys.has(h.key))
        .map(evaluationColumnHeader),
    ];
    if (canEditEvaluation) {
      header.push({
        text: i18n.t("courses:c.save"),
        key: "isModified",
        width: "72px",
        textAlign: "center",
        type: "status",
        status: {
          false: { text: i18n.t("courses:c.save"), color: "gray" },
          true: {
            text: i18n.t("courses:c.save"),
            color: "red",
            onClick: evaluationAction,
          },
        },
      });
    }
    return header;
  };

  const evalColumnOptions = useMemo(
    () =>
      formEvaluationHeader
        .filter((h) => h.key && h.text)
        .map((h) => ({ key: h.key as string, text: h.text as string })),
    [formEvaluationHeader]
  );

  return (
    <>
      <div className={style.section} data-fill-page="">
        {!isLoadingSyllabus && syllabusMatchesPid ? (
          <div className={"syllabus-enrollments-wrapper"}>
            <div className={"syllabus"}>
              <div
                className={style.course_header}
                data-fill-hide=""
                style={courseColorStyle(syllabus.coverColor, syllabus._id)}
              >
                <CourseCoverImage
                  coverImage={syllabus.coverImage}
                  coverColor={syllabus.coverColor}
                  classTitle={syllabus.classTitle}
                  syllabusId={syllabus._id}
                />
                <div className={style.course_header_info}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px", flexWrap: "wrap" }}>
                    <div className={style.title} style={{ flex: "1 1 auto", minWidth: 0 }}>{syllabus.classTitle}</div>
                    <div className={style.no_print} style={{ display: "flex", gap: "8px", alignItems: "center", flexShrink: 0 }}>
                      {currentRegistration?.permissionSyllabusV2 && isMentor && (
                        <>
                          <Button
                            type={"ghost"}
                            style={{
                              borderRadius: "4px",
                              height: "32px",
                              boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
                            }}
                            onClick={() => {
                              navigate(
                                `/courses/edit/${pid}?byMentor=true${
                                  enrollmentList.length > 0 ? "&strictMode=true" : ""
                                }`,
                                { replace: true }
                              );
                            }}
                          >
                            {i18n.t("courses:c.edit")}
                          </Button>
                          <Button
                            type={"ghost"}
                            style={{
                              borderRadius: "4px",
                              height: "32px",
                              boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
                            }}
                            onClick={() => {
                              if (
                                window.confirm(
                                  i18n.t(enrollmentList.length > 0 ? "courses:mentoring.confirmDeleteWithEval" : "courses:c.confirmDelete")
                                ) === true
                              ) {
                                SyllabusAPI.DSyllabus({ params: { _id: syllabus._id } })
                                  .then(() => {
                                    alert(SUCCESS_MESSAGE);
                                    navigate(courseListPath(COURSE_LIST_TAB.mentoring));
                                  })
                                  .catch((err) => {
                                    ALERT_ERROR(err);
                                  });
                              } else {
                                return false;
                              }
                            }}
                          >
                            {i18n.t("courses:c.delete")}
                          </Button>
                        </>
                      )}
                      {canManageAltBoard && altBoard && (
                        <div
                          className={`btn ${style.print_btn}`}
                          onClick={() => setShowBoardManagePopup(true)}
                          title={i18n.t("courses:mentoring.boardSettings")}
                          aria-label={i18n.t("courses:mentoring.boardSettings")}
                        >
                          <Svg type="settings" width="20px" height="20px" />
                        </div>
                      )}
                      <div
                        className={`btn ${style.print_btn}`}
                        onClick={() => {
                          printPage(syllabus?.classTitle);
                        }}
                        title={i18n.t("courses:c.print")}
                      >
                        <Svg type={"print"} />
                      </div>
                    </div>
                  </div>
                  <div className={style.meta_section}>
                    <CourseMetaInfo
                      items={metaItems()}
                      confirmedStatus={confirmedStatus}
                      onStatusClick={() => setConfirmStatusPopupActive(true)}
                    />
                  </div>
                </div>
              </div>
              <div data-fill-hide=""><Divider /></div>
              <div style={{ marginTop: "12px" }}>
              <Tab
                align="flex-start"
                defaultTab={COURSE_TAB.syllabus}
                badges={boardTabBadges}
                onTabChange={(tabKey) => {
                  if (tabKey === BOARD_TAB.chat) markChatRead();
                  if (tabKey === BOARD_TAB.activities || tabKey === BOARD_TAB.docs) {
                    refreshBoardBadges();
                  }
                }}
                items={[
                  courseTab(COURSE_TAB.syllabus,
                    <>
                      <div className={style.title} style={{ marginTop: "16px", marginBottom: "12px" }}>{i18n.t("courses:tab.syllabus")}</div>
                      <EditorParser
                        type="syllabus"
                        auth="view"
                        defaultValues={syllabus.info}
                        data={currentSeason?.formSyllabus}
                      />
                    </>
                  ),
                  ...(boardFeatureEnabled && altBoard && (isMentor || canManageAltBoard || getMyAltBoardRole(altBoard, currentUser, currentRegistration?.role)) // 볼 수 있는 보드만 탭으로(#2734)
                    ? courseBoardTabs(altBoard, isChatEnabled, driveEnabled)
                    : boardFeatureEnabled &&
                        isMentor &&
                        !isAltBoardLoading
                      ? [
                          courseTab(COURSE_TAB.board,
                            <div style={{ marginTop: "16px" }}>
                              <SyllabusBoardCreatePanel
                                isCreating={isAltBoardCreating}
                                onCreate={async () => {
                                  const created = await createBoard();
                                  if (created) {
                                    navigate(
                                      `${location.pathname}${location.search}#${BOARD_TAB.activities}`,
                                      { replace: true }
                                    );
                                  }
                                }}
                              />
                            </div>
                          ),
                        ]
                      : []),
                  ...(rosterReadable ? [courseTab(COURSE_TAB.users,
                    <UsersTab
                      syllabusId={pid ?? ""} classTitle={syllabus?.classTitle ?? ""}
                      isMentor={isMentor}
                      rows={enrollmentList}
                      isLoading={isEnrollmentsLoading}
                      header={studentListHeader()}
                      onTableChange={(e: any) => {
                        setTimeout(() => {
                          enrollmentListRef.current = e;
                          setIsChecked(_.find(e, { tableRowChecked: true }));
                        }, 50);
                      }}
                      hasAltBoard={!!altBoard}
                      isAltBoardSyncing={isAltBoardSyncing}
                      onSyncBoard={syncBoard}
                      isChecked={!!isChecked}
                      isConfirmed={confirmedStatus === "fullyConfirmed"}
                      onInvite={() => setEnrollBulkPopupActive(true)}
                      onRemove={onClickRemoveHandler}
                    />
                  )] : []),
                  ...(isMentor
                    ? [
                        courseTab(COURSE_TAB.evaluation,
                          <div style={{ marginTop: "16px" }}>
                            {alterDraftNotice ? (
                              <div
                                role="status"
                                style={{
                                  marginBottom: "12px",
                                  padding: "10px 12px",
                                  borderRadius: "8px",
                                  background: "var(--color-bg-subtle, #f4f6fa)",
                                  fontSize: "14px",
                                }}
                              >
                                {alterDraftNotice}
                              </div>
                            ) : null}
                            <EvaluationToolbar
                              title={i18n.t("courses:tab.evaluation")}
                              count={
                                !isEnrollmentsLoading
                                  ? filteredEnrollments.length
                                  : undefined
                              }
                              keyword={evalKeyword}
                              onKeywordChange={setEvalKeyword}
                              columns={evalColumnOptions}
                              visibleKeys={effectiveVisibleEvalKeys}
                              onToggle={handleEvalColumnToggle}
                              onShowAll={handleEvalShowAllColumns}
                              onReset={handleEvalFilterReset}
                              onDownloadCsvTemplate={
                                canEditEvaluation
                                  ? downloadEvaluationCsvTemplate
                                  : undefined
                              }
                              onImportFromCsv={
                                canEditEvaluation
                                  ? () => setShowImportCsvPopup(true)
                                  : undefined
                              }
                              onImportFromBoard={
                                altBoard && canEditEvaluation
                                  ? () => setShowImportEvalPopup(true)
                                  : undefined
                              }
                            >
                              {!isEnrollmentsLoading &&
                              filteredEnrollments.length === 0 ? (
                                <div
                                  style={{
                                    padding: "32px 12px",
                                    textAlign: "center",
                                    color: "var(--text-color-2)",
                                    fontSize: "14px",
                                  }}
                                >
                                  {i18n.t("courses:mentoring.noMatch")}
                                </div>
                              ) : (
                                <div style={{ paddingTop: 12 }}>
                                  <MentoringTable
                                    type="object-array"
                                    data={
                                      !isEnrollmentsLoading
                                        ? evaluationRows
                                        : []
                                    }
                                    widthsKey={EVAL_WIDTHS_KEY}
                                    defaultPageBy={50}
                                    onBlur={(e: any) => {
                                      mergeEnrollmentRowsById(e);
                                      for (const item of e) {
                                        if (item.isModified === true) {
                                          const evaluation = evaluationOf(item);
                                          saveEvaluation(item._id, evaluation)
                                            .then(() => {
                                              markEnrollmentSaved(item._id, evaluation);
                                            })
                                            .catch((err: any) => {
                                              ALERT_ERROR(err);
                                            });
                                        }
                                      }
                                    }}
                                    onChange={(e: any) => mergeEnrollmentRowsById(e, false)}
                                    header={evaluationHeader()}
                                  />
                                </div>
                              )}
                            </EvaluationToolbar>
                          </div>
                        ),
                      ]
                    : []),
                ]}
              />
              </div>
            </div>
          </div>
        ) : (
          <Loading height={"calc(100vh - 55px)"} />
        )}
      </div>
      {confirmStatusPopupActive && (
        <Popup
          setState={setConfirmStatusPopupActive}
          title={i18n.t("courses:c.confirmTitle")}
          closeBtn
        >
          <MentoringTable
            type="object-array"
            data={syllabus?.teachers}
            header={[
              {
                text: "No",
                type: "text",
                key: "tableRowIndex",
                width: "48px",
                textAlign: "center",
                whiteSpace: "pre",
              },
              {
                text: i18n.t("courses:c.teacherId"),
                key: "userId",
                type: "text",
                textAlign: "center",
                whiteSpace: "pre",
              },
              {
                text: i18n.t("courses:c.teacherName"),
                key: "userName",
                type: "text",
                textAlign: "center",
                whiteSpace: "pre",
              },
              {
                text: i18n.t("courses:c.status"),
                key: "confirmed",
                width: "120px",
                textAlign: "center",
                type: "status",
                status: {
                  false: {
                    text: i18n.t("courses:c.notConfirmed"),
                    color: "red",
                    onClick: (e: any) => {
                      if (e._id === currentUser._id) {
                        SyllabusAPI.UConfirmSyllabus({
                          params: { _id: syllabus?._id },
                        })
                          .then(() => {
                            alert(SUCCESS_MESSAGE);
                            setIsLoadingSyllabus(true);
                          })
                          .catch((err) => {
                            ALERT_ERROR(err);
                          });
                      }
                    },
                  },
                  true: {
                    text: i18n.t("courses:c.confirmed"),
                    color: "green",
                    onClick: (e: any) => {
                      if (e._id === currentUser._id) {
                        if (syllabus?.count !== 0)
                          alert(
                            i18n.t("courses:c.cantCancelConfirm")
                          );
                        else {
                          SyllabusAPI.UCancleConfirmSyllabus({
                            params: { _id: syllabus?._id },
                          })
                            .then((res) => {
                              alert(SUCCESS_MESSAGE);
                              setIsLoadingSyllabus(true);
                            })
                            .catch((err) => {
                              ALERT_ERROR(err);
                            });
                        }
                      }
                    },
                  },
                },
              },
            ]}
          />
        </Popup>
      )}
      {enrollBulkPopupActive && (
        <EnrollBulkPopup
          setPopupActive={setEnrollBulkPopupActive}
          courseData={syllabus}
          setIsEnrollmentListLoading={setIsEnrollmentsLoading}
        />
      )}
      {showBoardManagePopup && altBoard && (
        <BoardManagePopup
          board={altBoard}
          setState={setShowBoardManagePopup}
          onSuccess={async () => {
            await reloadBoard();
            refreshBoardBadges();
          }}
          onDuplicateRequest={() => {
            setShowBoardManagePopup(false);
            setShowBoardDuplicateFlow(true);
          }}
        />
      )}
      {showBoardDuplicateFlow && altBoard && (
        <BoardDuplicateFlow
          sourceBoard={altBoard}
          setState={setShowBoardDuplicateFlow}
          onSuccess={() => {
            /* 복제본은 미연결 일반 보드 — 목록에서 확인 */
          }}
        />
      )}
      {showImportEvalPopup && altBoard && pid && (
        <ImportEvaluationFromBoardPopup
          syllabusId={pid}
          boardId={altBoard._id}
          setState={setShowImportEvalPopup}
          onImported={() => setIsEnrollmentsLoading(true)}
        />
      )}
      {showImportCsvPopup && pid && (
        <ImportEvaluationFromCsvPopup
          syllabusId={pid}
          enrollments={enrollmentList}
          setState={setShowImportCsvPopup}
          onImported={() => setIsEnrollmentsLoading(true)}
        />
      )}
      {statusPopupActive && (
        <Popup
          setState={() => {}}
          style={{ maxWidth: "640px", width: "100%" }}
          title={i18n.t("courses:users.uninvite")}
          contentScroll
        >
          <div>
            <Progress value={ratio} style={{ margin: "12px 0px" }} />
            {ratio === 1 && (
              <div>
                <Button
                  type={"ghost"}
                  onClick={() => {
                    setStatusPopupActive(false);
                    setIsEnrollmentsLoading(true);
                  }}
                  style={{
                    borderRadius: "4px",
                    height: "32px",
                    boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
                    marginTop: "24px",
                  }}
                >
                  {i18n.t("courses:c.ok")}
                </Button>
              </div>
            )}
          </div>
        </Popup>
      )}
    </>
  );
};

export default CoursePid;
