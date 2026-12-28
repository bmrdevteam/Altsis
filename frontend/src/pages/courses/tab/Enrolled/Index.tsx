/**
 * @file Enrolled Course View
 * @page 수강 수업 상세페이지
 *
 * more info on selected courses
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
import { messageFromResponse } from "hooks/_message";
import i18n from "i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";
import { isSchoolManager } from "utils/schoolManager";
import { printPage } from "utils/printArea";
// tab pages
import style from "style/pages/courses/course.module.scss";

// components
import Divider from "components/divider/Divider";
import Popup from "components/popup/Popup";
import Table from "components/tableV2/Table";
import { evaluationFileColumn } from "pages/courses/evaluation/evaluationFileColumn";
import { createKeyedQueue } from "utils/keyedQueue";
import Tab from "components/tab/Tab";

import EditorParser from "editor/EditorParser";
import useSyllabusAltBoard from "pages/courses/tab/Mentoring/useSyllabusAltBoard";
import useDriveEnabled from "components/drive/useDriveEnabled";
import { courseBoardTabs } from "../courseBoardTabs";
import { COURSE_LIST_TAB, COURSE_TAB, courseListPath, courseTab, courseTabOfHash, isLegacyRecordsTab } from "pages/courses/courseTabKeys";
import { BOARD_TAB } from "utils/boardTabs";
import useAltBoardBadges from "pages/boards/altBoard/useAltBoardBadges";

import _ from "lodash";

import Loading from "components/loading/Loading";
import Svg from "assets/svg/Svg";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import CourseMetaInfo, { ConfirmedStatus } from "pages/courses/view/CourseMetaInfo";
import CourseCoverImage, {
  courseColorStyle,
} from "pages/courses/view/CourseCoverImage";
import useRegisterAlterSyllabusView from "hooks/useRegisterAlterSyllabusView";

type Props = {};

const CourseEnrollment = (props: Props) => {
  const { pid } = useParams<"pid">();
  const { currentUser, currentRegistration, currentSeason, currentSchool } = useAuth();
  const navigate = useAppNavigate();
  const location = useLocation();
  const { EnrollmentAPI, SyllabusAPI } = useAPIv2();

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLoadingEvaluation, setIsLoadingEvaluation] =
    useState<boolean>(false);

  const [enrollmentData, setEnrollmentData] = useState<any>();
  const [syllabusData, setSyllabusData] = useState<any>();

  const [courseData, setCourseData] = useState<any>();
  const [confirmedStatus, setConfirmedStatus] =
    useState<ConfirmedStatus>("notConfirmed");
  const [confirmStatusPopupActive, setConfirmStatusPopupActive] =
    useState<boolean>(false);

  const [formEvaluationHeader, setFormEvaluationHeader] = useState<any[]>([]);
  const [fieldEvaluationList, setFieldEvaluationList] = useState<any[]>([]);

  const [enrollments, setEnrollments] = useState<any[]>();
  const queueSave = useRef(createKeyedQueue()).current;

  /** 표에 넘길 내 평가 한 줄. 화면을 다시 그릴 때마다 새로 만들면 표가 쓰던 글을 지운다. */
  const evaluationRows = useMemo(() => [enrollmentData], [enrollmentData]);

  const saveEvaluation = (evaluation: Record<string, unknown>) =>
    queueSave("evaluation", () =>
      EnrollmentAPI.UEvaluation({ params: { _id: pid as string }, data: { evaluation } })
    );

  const evaluationColumns: any[] = formEvaluationHeader.map((column) =>
    column.type === "file" ? evaluationFileColumn(column, enrollmentData, saveEvaluation) : column
  );

  const boardFeatureEnabled =
    currentSchool?.boardEnabled !== false &&
    currentSchool?.academyFeatures?.boardEnabled !== false;

  const { altBoard } = useSyllabusAltBoard(
    boardFeatureEnabled && enrollmentData?.syllabus
      ? enrollmentData.syllabus
      : undefined
  );

  const driveEnabled = useDriveEnabled();
  const isChatEnabled =
    !!altBoard &&
    currentSchool?.chatEnabled !== false &&
    currentSchool?.academyFeatures?.chatEnabled !== false &&
    altBoard.chatEnabled !== false;

  const activeCourseTab = courseTabOfHash(location.hash);
  const isSyllabusPlanTab =
    !activeCourseTab || activeCourseTab === COURSE_TAB.syllabus;
  const courseForAlter = syllabusData
    ? { ...enrollmentData, ...syllabusData }
    : enrollmentData;

  useRegisterAlterSyllabusView({
    enabled: !!courseForAlter && isSyllabusPlanTab,
    course: courseForAlter,
    formSyllabus: currentSeason?.formSyllabus,
  });

  const { badges: boardTabBadges, markChatRead, refresh: refreshBoardBadges } =
    useAltBoardBadges(altBoard, {
      chatEnabled: isChatEnabled,
      activeTab: activeCourseTab,
    });

  useEffect(() => {
    if (activeCourseTab !== COURSE_TAB.board && !isLegacyRecordsTab(activeCourseTab)) return;
    if (altBoard || isLegacyRecordsTab(activeCourseTab)) {
      navigate(`${location.pathname}${location.search}#${BOARD_TAB.activities}`, { replace: true });
    }
  }, [
    activeCourseTab,
    altBoard,
    location.pathname,
    location.search,
    navigate,
  ]);

  const metaItems = () => {
    const items = [];
    if (currentSeason?.subjects?.label) {
      items.push({
        label: _.join(currentSeason.subjects.label, "/"),
        value: _.join(enrollmentData?.subject, "/"),
      });
    }
    items.push(
      { label: i18n.t("courses:meta.classroom"), value: enrollmentData?.classroom || i18n.t("courses:c.none") },
      {
        label: i18n.t("courses:meta.time"),
        value: _.join(
          enrollmentData?.time?.map((timeBlock: any) => timeBlock.label),
          ", "
        ),
      },
      { label: i18n.t("courses:meta.point"), value: String(enrollmentData?.point) },
      { label: i18n.t("courses:meta.limit"), value: String(enrollmentData?.limit) },
      { label: i18n.t("courses:meta.owner"), value: enrollmentData?.userName },
      {
        label: i18n.t("courses:meta.teacher"),
        value: _.join(
          enrollmentData?.teachers?.map((teacher: any) => teacher.userName),
          ", "
        ),
      }
    );
    return items;
  };

  const ClassInfo = () => {
    return (
      <EditorParser
        type="syllabus"
        auth="view"
        defaultValues={syllabusData?.info || courseData?.info}
        data={currentSeason?.formSyllabus}
      />
    );
  };

  useEffect(() => {
    if (
      currentUser?._id &&
      currentRegistration?._id &&
      currentSeason?.formEvaluation
    ) {
      setIsLoading(true);
    }
    return () => {};
  }, [currentUser, currentRegistration, currentSeason]);

  useEffect(() => {
    if (isLoading && pid) {
      EnrollmentAPI.REnrollment({ params: { _id: pid } })
        .then(({ enrollment }) => {
          if (enrollment.season !== currentSeason._id) {
            navigate(courseListPath(COURSE_LIST_TAB.enrolled), { replace: true });
          }

          if (
            enrollment.student !== currentUser._id &&
            isSchoolManager(
              currentUser,
              enrollment.school || currentSchool?._id
            )
          ) {
            navigate(`../mentoring/${enrollment.syllabus}`, { replace: true });
            return;
          }

          if (_.find(enrollment.teachers, { _id: currentUser._id })) {
            if (
              window.confirm(
                i18n.t("courses:enrolled.goMentoring")
              )
            ) {
              navigate(`../mentoring/${enrollment.syllabus}`, {
                replace: true,
              });
            }
          }

          if (enrollment.student !== currentUser._id) {
            navigate("/courses", { replace: true });
          }

          setCourseData(enrollment);
          setEnrollmentData(enrollment);

          // 최신 강의계획서 데이터 조회 (커버 이미지, info 등 동기화)
          SyllabusAPI.RSyllabus({ params: { _id: enrollment.syllabus } })
            .then(({ syllabus }) => {
              setSyllabusData(syllabus);
            })
            .catch(() => {});

          let _formEvaluationHeader: any[] = [];
          if (currentRegistration?.permissionEvaluationV2) {
            currentSeason.formEvaluation.forEach((val: any) => {
              const text = val.label;
              const key = "evaluation." + text;

              if (val.type === "file") {
                if (val.auth.edit.student || val.auth.view.student) {
                  _formEvaluationHeader.push({ text, key, type: "file", editable: val.auth.edit.student });
                }
              } else if (val.auth.edit.student) {
                fieldEvaluationList.push({
                  text,
                  key,
                });
                _formEvaluationHeader.push({
                  text,
                  key,
                  type: val.type ?? "input",
                });
              } else if (val.auth.view.student) {
                _formEvaluationHeader.push({
                  text,
                  key,
                  type: "text",
                  whiteSpace: "pre-wrap",
                });
              }
            });
          } else {
            currentSeason.formEvaluation.forEach((val: any) => {
              if (val.auth.edit.student || val.auth.view.student)
                _formEvaluationHeader.push({
                  text: val.label,
                  key: "evaluation." + val.label,
                  type: val.type === "file" ? "file" : "text",
                  whiteSpace: "pre-wrap",
                });
            });
          }
          setFieldEvaluationList([...fieldEvaluationList]);
          setFormEvaluationHeader(_formEvaluationHeader);
          setIsLoading(false);

          // is this syllabus fully confirmed?
          let confirmedCnt = 0;
          for (let teacher of enrollment.teachers) {
            if (teacher.confirmed) {
              confirmedCnt++;
            }
          }
          setConfirmedStatus(
            confirmedCnt === 0
              ? "notConfirmed"
              : confirmedCnt === enrollment.teachers.length
              ? "fullyConfirmed"
              : "semiConfirmed"
          );
          EnrollmentAPI.REnrollments({
            query: { syllabus: enrollment.syllabus },
          }).then(({ enrollments }) => {
            setEnrollments(enrollments);
          });
        })
        .catch((err) => {
          ALERT_ERROR(err);
          navigate("/courses");
        });
    }
    return () => {};
  }, [isLoading]);

  useEffect(() => {
    if (isLoadingEvaluation && pid) {
      EnrollmentAPI.REnrollment({ params: { _id: pid } })
        .then(({ enrollment }) => {
          setEnrollmentData(enrollment);
          setIsLoadingEvaluation(false);
        })
        .catch((err) => {
          alert(messageFromResponse(err, i18n.t("courses:c.error")));
          navigate("/courses");
        });
    }
    return () => {};
  }, [isLoadingEvaluation]);

  return !isLoading ? (
    <>
      <div className={style.section} data-fill-page="">
        <div
          className={style.course_header}
          data-fill-hide=""
          style={courseColorStyle(
            syllabusData?.coverColor || enrollmentData?.coverColor,
            enrollmentData?.syllabus || pid || ""
          )}
        >
          <CourseCoverImage
            coverImage={syllabusData?.coverImage || enrollmentData?.coverImage}
            coverColor={syllabusData?.coverColor || enrollmentData?.coverColor}
            classTitle={enrollmentData?.classTitle || ""}
            syllabusId={enrollmentData?.syllabus || pid || ""}
          />
          <div className={style.course_header_info}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div className={style.title}>{enrollmentData?.classTitle}</div>
              <div
                className={`btn ${style.print_btn}`}
                onClick={() => {
                  printPage(enrollmentData?.classTitle);
                }}
                title={i18n.t("courses:c.print")}
              >
                <Svg type={"print"} />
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
                <ClassInfo />
              </>
            ),
            ...(boardFeatureEnabled && altBoard
              ? courseBoardTabs(altBoard, isChatEnabled, driveEnabled)
              : []),
            courseTab(COURSE_TAB.users,
              <div style={{ marginTop: "16px" }}>
                <div className={style.title} style={{ marginBottom: "12px" }}>{i18n.t("courses:tab.users")}</div>
                <Table
                  type="object-array"
                  data={enrollments || []}
                  header={[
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
                    },
                    {
                      text: "ID",
                      key: "studentId",
                      type: "text",
                      textAlign: "center",
                    },
                    {
                      text: i18n.t("courses:c.name"),
                      key: "studentName",
                      type: "text",
                      textAlign: "center",
                    },
                  ]}
                />
              </div>
            ),
            courseTab(COURSE_TAB.evaluation,
              <>
                <div className={style.title} style={{ marginTop: "16px", marginBottom: "12px" }}>{i18n.t("courses:tab.evaluation")}</div>
                {isLoadingEvaluation ? (
                  <Loading height={"calc(100vh - 55px)"} />
                ) : formEvaluationHeader.length === 0 ? (
                  <div className={style.empty}>{i18n.t("courses:enrolled.noEval")}</div>
                ) : (
                  <div>
                    {currentRegistration?.permissionEvaluationV2 ? (
                      <Table
                        type="object-array"
                        data={evaluationRows}
                        header={[
                          ...evaluationColumns,
                          {
                            text: i18n.t("courses:c.save"),
                            key: "evaluation",
                            onClick: (e: any) => {
                              if (!pid) return;
                              const evaluation: any = {};
                              for (let obj of fieldEvaluationList) {
                                evaluation[obj.text] = e[obj.key];
                              }
                              saveEvaluation(evaluation)
                                .then(() => {
                                  alert(SUCCESS_MESSAGE);
                                  setIsLoadingEvaluation(true);
                                })
                                .catch((err: any) => ALERT_ERROR(err));
                            },
                            type: "button",

                            textAlign: "center",
                            width: "80px",
                            btnStyle: {
                              round: true,
                              border: true,
                              padding: "4px",
                              color: "red",
                              background: "#FFF1F1",
                            },
                            fontWeight: "600",
                          },
                        ]}
                      />
                    ) : (
                      <Table
                        type="object-array"
                        data={evaluationRows}
                        header={evaluationColumns}
                      />
                    )}
                  </div>
                )}
              </>
            ),
          ]}
        />
        </div>
        {confirmStatusPopupActive && (
          <Popup
            setState={setConfirmStatusPopupActive}
            title={i18n.t("courses:c.confirmTitle")}
            closeBtn
          >
            <Table
              type="object-array"
              data={courseData?.teachers}
              header={[
                {
                  text: "No",
                  type: "text",
                  key: "tableRowIndex",
                  width: "48px",
                  textAlign: "center",
                },
                {
                  text: i18n.t("courses:c.teacherId"),
                  key: "userId",
                  type: "text",
                  textAlign: "center",
                },
                {
                  text: i18n.t("courses:c.teacherName"),
                  key: "userName",
                  type: "text",
                  textAlign: "center",
                },

                {
                  text: i18n.t("courses:c.status"),
                  key: "confirmed",
                  width: "120px",
                  textAlign: "center",
                  type: "status",
                  status: {
                    false: { text: i18n.t("courses:c.notConfirmed"), color: "red" },
                    true: { text: i18n.t("courses:c.confirmed"), color: "green" },
                  },
                },
              ]}
            />
          </Popup>
        )}
      </div>
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
};

export default CourseEnrollment;
