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
  isStudentViewField,
  isTeacherEditableField,
  resolveFormEvaluation,
} from "utils/evaluationForm";
import style from "style/pages/courses/course.module.scss";

import _ from "lodash";
import EditorParser from "editor/EditorParser";
import Divider from "components/divider/Divider";
import Button from "components/button/Button";

import MentoringTable, { TTableHeader } from "pages/courses/table/MentoringTable";
import Popup from "components/popup/Popup";
import Loading from "components/loading/Loading";
import Svg from "assets/svg/Svg";
import Tab from "components/tab/Tab";

import EnrollBulkPopup from "./EnrollBulkPopup";
import EvaluationToolbar from "./EvaluationToolbar";
import SyllabusBoardCreatePanel from "./SyllabusBoardCreatePanel";
import useSyllabusAltBoard from "./useSyllabusAltBoard";
import ImportEvaluationFromBoardPopup from "./ImportEvaluationFromBoardPopup";
import ImportEvaluationFromCsvPopup from "./ImportEvaluationFromCsvPopup";
import AltBoardView from "pages/boards/altBoard/AltBoardView";
import useAltBoardBadges from "pages/boards/altBoard/useAltBoardBadges";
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

  const boardFeatureEnabled =
    currentSchool?.boardEnabled !== false &&
    currentSchool?.academyFeatures?.boardEnabled !== false;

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

  const isChatEnabled =
    !!altBoard &&
    currentSchool?.chatEnabled !== false &&
    currentSchool?.academyFeatures?.chatEnabled !== false &&
    altBoard.chatEnabled !== false;

  const activeCourseTab = decodeURI(location.hash || "").replace("#", "");

  const { badges: boardTabBadges, markChatRead, refresh: refreshBoardBadges } =
    useAltBoardBadges(altBoard, {
      chatEnabled: isChatEnabled,
      activeTab: activeCourseTab,
    });

  // 구 해시 #보드·#기록 → 연결 여부에 따라 활동 또는 보드(생성)
  useEffect(() => {
    if (activeCourseTab !== "보드" && activeCourseTab !== "기록") return;
    if (isAltBoardLoading) return;
    if (altBoard || activeCourseTab === "기록") {
      navigate(`${location.pathname}${location.search}#활동`, { replace: true });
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

  /** 필터된 테이블 행을 _id 기준으로 원본 enrollmentList에 병합 */
  const mergeEnrollmentRowsById = (rows: any[]) => {
    const byId = new Map(rows.map((r) => [r._id, r]));
    const next = enrollmentListRef.current.map((orig) => {
      const updated = byId.get(orig._id);
      if (!updated) return orig;
      const { tableRowIndex: _filteredIndex, ...rest } = updated;
      return { ...orig, ...rest, tableRowIndex: orig.tableRowIndex };
    });
    enrollmentListRef.current = next;
    setEnrollmentList([...next]);
  };

  const markEnrollmentSaved = (enrollmentId: string) => {
    const next = enrollmentListRef.current.map((row) =>
      row._id === enrollmentId ? { ...row, isModified: false } : row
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
    !activeCourseTab || activeCourseTab === "계획서";
  const isEvaluationTab = activeCourseTab === "평가";
  const syllabusMatchesPid =
    !!syllabus?._id && String(syllabus._id) === String(pid ?? "");

  useRegisterAlterSyllabusView({
    enabled: syllabusMatchesPid && !isLoadingSyllabus && isSyllabusPlanTab,
    course: syllabus,
    formSyllabus: currentSeason?.formSyllabus,
  });

  // 사용자 탭: 수업 문맥이 없어 Alter가 「일반」으로 보고 「이 수업」을 되물었다(#708).
  const isUsersTab = activeCourseTab === "사용자";
  useRegisterAlterSnapshot({
    enabled: syllabusMatchesPid && !isLoadingSyllabus && isUsersTab,
    pageType: "course",
    label: syllabus?.classTitle ? `${syllabus.classTitle} · 사용자` : "수업 · 사용자",
    classTitle: syllabus?.classTitle || "",
    syllabusId: syllabus?._id || pid || "",
    getChatSnapshot: (): TAlterChatSnapshot => {
      const rows = enrollmentListRef.current || [];
      const shown = rows.slice(0, 40);
      return {
        summary: `수업 「${syllabus?.classTitle || "수업"}」 수강생 ${rows.length}명${
          syllabus?.limit ? `(정원 ${syllabus.limit}명)` : ""
        }`,
        items: shown.map((row: any) => {
          const fields: Record<string, string> = {};
          if (row.studentGrade) fields["학년"] = String(row.studentGrade);
          return { title: String(row.studentName || "학생"), fields };
        }),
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
    label: syllabus?.classTitle
      ? `${syllabus.classTitle} · 평가`
      : "평가",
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
      .filter((item) => isTeacherEditableField(item))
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
        ? `Alter 초안 ${result.applied}칸을 채웠습니다. 아직 저장되지 않았습니다. 확인 후 행별 「저장」을 눌러 주세요.`
        : "Alter 초안을 넣을 빈 칸이 없었습니다. 이미 쓴 칸은 그대로 두었습니다."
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
      .filter(
        (item) => isTeacherEditableField(item) || isStudentViewField(item)
      )
      .map((item) => item.label);

    const body = buildEvaluationCsv(enrollmentList, downloadLabels);
    const csv = "\uFEFF" + body;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${syllabus?.classTitle || "evaluation"}_평가양식.csv`;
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
      const evaluation: any = {};
      for (const obj of fieldEvaluationList) {
        evaluation[obj.text] = row[obj.key];
      }
      try {
        await EnrollmentAPI.UEvaluation({ params: { _id: row._id }, data: { evaluation } });
        markEnrollmentSaved(row._id);
        saved += 1;
      } catch (_) {
        failed += 1;
      }
    }
    return { saved, failed };
  }

  const evaluationAction = (e: any) => {
    const evaluation: any = {};
    for (let obj of fieldEvaluationList) {
      evaluation[obj.text] = e[obj.key];
    }
    EnrollmentAPI.UEvaluation({
      params: {
        _id: e._id,
      },
      data: { evaluation },
    })
      .then(() => {
        markEnrollmentSaved(e._id);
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
      { label: "강의실", value: syllabus.classroom || "없음" },
      {
        label: "시간",
        value: _.join(
          syllabus?.time.map((timeBlock: any) => timeBlock.label),
          ", "
        ),
      },
      { label: "학점", value: String(syllabus.point) },
      {
        label: "수강/정원",
        value: `${enrollmentList.length}/${syllabus.limit}`,
      },
      { label: "개설자", value: syllabus.userName },
      {
        label: "교사",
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
                  .filter((column) => column.type !== "text")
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
        const list = (Array.isArray(enrollments) ? enrollments : []).map(
          (enrollment: any) => {
            return { ...enrollment, isModified: false };
          }
        );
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
  }, [isEnrollmentsLoading, pid, isMentor]);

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
        text: "학년",
        key: "studentGrade",
        type: "text",
        textAlign: "center",
        whiteSpace: "pre",
      },
      {
        text: "이름",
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

  const evaluationHeader = (): TTableHeader[] => {
    const header: TTableHeader[] = [
      {
        text: "학년",
        key: "studentGrade",
        type: "text",
        textAlign: "center",
        whiteSpace: "pre",
        width: "72px",
      },
      {
        text: "이름",
        key: "studentName",
        type: "text",
        textAlign: "center",
        whiteSpace: "pre",
        width: "88px",
      },
      {
        text: "ID",
        key: "studentId",
        type: "text",
        textAlign: "center",
        whiteSpace: "pre",
        width: "120px",
      },
    ];
    // 평가 항목 열은 width를 두지 않아 남은 가로 공간을 가져감
    const visibleFormHeaders = formEvaluationHeader.filter(
      (h) => h.key && effectiveVisibleEvalKeys.has(h.key)
    );
    header.push(...visibleFormHeaders);
    if (canEditEvaluation) {
      header.push({
        text: "저장",
        key: "isModified",
        width: "72px",
        textAlign: "center",
        type: "status",
        status: {
          false: { text: "저장", color: "gray" },
          true: {
            text: "저장",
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
      <div className={style.section}>
        {!isLoadingSyllabus && syllabusMatchesPid ? (
          <div className={"syllabus-enrollments-wrapper"}>
            <div className={"syllabus"}>
              <div
                className={style.course_header}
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
                            수정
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
                                  `정말 삭제하시겠습니까?${
                                    enrollmentList.length > 0
                                      ? " 평가도 함께 삭제됩니다."
                                      : ""
                                  }`
                                ) === true
                              ) {
                                SyllabusAPI.DSyllabus({ params: { _id: syllabus._id } })
                                  .then(() => {
                                    alert(SUCCESS_MESSAGE);
                                    navigate("/courses#담당%20수업");
                                  })
                                  .catch((err) => {
                                    ALERT_ERROR(err);
                                  });
                              } else {
                                return false;
                              }
                            }}
                          >
                            삭제
                          </Button>
                        </>
                      )}
                      {canManageAltBoard && altBoard && (
                        <div
                          className={`btn ${style.print_btn}`}
                          onClick={() => setShowBoardManagePopup(true)}
                          title="보드 설정"
                          aria-label="보드 설정"
                        >
                          <Svg type="settings" width="20px" height="20px" />
                        </div>
                      )}
                      <div
                        className={`btn ${style.print_btn}`}
                        onClick={() => {
                          printPage(syllabus?.classTitle);
                        }}
                        title="인쇄"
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
              <Divider />
              <div style={{ marginTop: "12px" }}>
              <Tab
                align="flex-start"
                defaultTab="계획서"
                badges={boardTabBadges}
                onTabChange={(tabKey) => {
                  if (tabKey === "채팅") markChatRead();
                  if (tabKey === "활동" || tabKey === "문서") {
                    refreshBoardBadges();
                  }
                }}
                items={{
                  계획서: (
                    <>
                      <div className={style.title} style={{ marginTop: "16px", marginBottom: "12px" }}>계획서</div>
                      <EditorParser
                        type="syllabus"
                        auth="view"
                        defaultValues={syllabus.info}
                        data={currentSeason?.formSyllabus}
                      />
                    </>
                  ),
                  ...(boardFeatureEnabled && altBoard
                    ? {
                        활동: (
                          <div style={{ marginTop: "8px" }}>
                            <AltBoardView
                              board={altBoard}
                              embedded
                              surface="활동"
                            />
                          </div>
                        ),
                        문서: (
                          <div style={{ marginTop: "8px" }}>
                            <AltBoardView
                              board={altBoard}
                              embedded
                              surface="문서"
                            />
                          </div>
                        ),
                        ...(isChatEnabled
                          ? {
                              채팅: (
                                <div style={{ marginTop: "8px" }}>
                                  <AltBoardView
                                    board={altBoard}
                                    embedded
                                    surface="채팅"
                                  />
                                </div>
                              ),
                            }
                          : {}),
                      }
                    : boardFeatureEnabled &&
                        isMentor &&
                        !isAltBoardLoading
                      ? {
                          보드: (
                            <div style={{ marginTop: "16px" }}>
                              <SyllabusBoardCreatePanel
                                isCreating={isAltBoardCreating}
                                onCreate={async () => {
                                  const created = await createBoard();
                                  if (created) {
                                    navigate(
                                      `${location.pathname}${location.search}#활동`,
                                      { replace: true }
                                    );
                                  }
                                }}
                              />
                            </div>
                          ),
                        }
                      : {}),
                  사용자: (
                    <div style={{ marginTop: "16px" }} className={"enrollments"}>
                      <div style={{ display: "flex", alignItems: "center", marginBottom: "12px" }}>
                        <div className={style.title} style={{ marginBottom: "0", flex: "auto" }}>사용자</div>
                        {isMentor && (
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "flex-end",
                            gap: "12px",
                            alignItems: "center",
                          }}
                        >
                          {altBoard && (
                            <div
                              className={style.icon}
                              onClick={() => {
                                if (!isAltBoardSyncing) syncBoard();
                              }}
                              style={{
                                display: "flex",
                                gap: "4px",
                                alignItems: "center",
                                opacity: isAltBoardSyncing ? 0.6 : 1,
                              }}
                              title="보드 멤버를 현재 수강생과 동기화"
                            >
                              <Svg type="refresh" width="20px" height="20px" />
                              {isAltBoardSyncing ? "동기화 중..." : "수강생 동기화"}
                            </div>
                          )}
                          {!isChecked ? (
                            <div
                              className={style.icon}
                              onClick={(e: any) => {
                                if (confirmedStatus !== "fullyConfirmed") {
                                  alert(
                                    "수업이 승인되지 않아 학생을 초대할 수 없습니다."
                                  );
                                } else if (
                                  !currentRegistration?.permissionEnrollmentV2
                                ) {
                                  alert("수업 초대 권한이 없습니다.");
                                } else {
                                  setEnrollBulkPopupActive(true);
                                }
                              }}
                              style={{
                                display: "flex",
                                gap: "4px",
                                alignItems: "center",
                              }}
                            >
                              <Svg type="user_check" width="24px" height="24px" />
                              초대
                            </div>
                          ) : (
                            <>
                              <div
                                className={style.icon}
                                onClick={onClickRemoveHandler}
                                style={{
                                  display: "flex",
                                  gap: "4px",
                                  alignItems: "center",
                                }}
                              >
                                <Svg type="user_check" width="24px" height="24px" />
                                초대 취소
                              </div>
                            </>
                          )}
                        </div>
                        )}
                      </div>

                      <MentoringTable
                        type="object-array"
                        data={!isEnrollmentsLoading ? enrollmentList : []}
                        onChange={(e: any) => {
                          setTimeout(() => {
                            enrollmentListRef.current = e;
                            setIsChecked(
                              _.find(e, {
                                tableRowChecked: true,
                              })
                            );
                          }, 50);
                        }}
                        header={studentListHeader()}
                      />
                    </div>
                  ),
                  ...(isMentor
                    ? {
                        평가: (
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
                              title="평가"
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
                                  조건에 맞는 학생이 없습니다.
                                </div>
                              ) : (
                                <div style={{ paddingTop: 12 }}>
                                  <MentoringTable
                                    type="object-array"
                                    data={
                                      !isEnrollmentsLoading
                                        ? filteredEnrollments
                                        : []
                                    }
                                    defaultPageBy={50}
                                    onBlur={(e: any) => {
                                      mergeEnrollmentRowsById(e);
                                      for (const item of e) {
                                        if (item.isModified === true) {
                                          const evaluation: any = {};
                                          for (const obj of fieldEvaluationList) {
                                            evaluation[obj.text] =
                                              item[obj.key];
                                          }
                                          EnrollmentAPI.UEvaluation({
                                            params: {
                                              _id: item._id,
                                            },
                                            data: { evaluation },
                                          })
                                            .then(() => {
                                              markEnrollmentSaved(item._id);
                                            })
                                            .catch((err: any) => {
                                              ALERT_ERROR(err);
                                            });
                                        }
                                      }
                                    }}
                                    onChange={(e: any) => {
                                      setTimeout(() => {
                                        mergeEnrollmentRowsById(e);
                                      }, 50);
                                    }}
                                    header={evaluationHeader()}
                                  />
                                </div>
                              )}
                            </EvaluationToolbar>
                          </div>
                        ),
                      }
                    : {}),
                }}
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
          title="승인 상태"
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
                text: "교사 ID",
                key: "userId",
                type: "text",
                textAlign: "center",
                whiteSpace: "pre",
              },
              {
                text: "교사 이름",
                key: "userName",
                type: "text",
                textAlign: "center",
                whiteSpace: "pre",
              },
              {
                text: "상태",
                key: "confirmed",
                width: "120px",
                textAlign: "center",
                type: "status",
                status: {
                  false: {
                    text: "미승인",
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
                    text: "승인됨",
                    color: "green",
                    onClick: (e: any) => {
                      if (e._id === currentUser._id) {
                        if (syllabus?.count !== 0)
                          alert(
                            "수강신청한 학생이 있으면 승인을 취소할 수 없습니다."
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
          title="초대 취소"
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
                  확인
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
