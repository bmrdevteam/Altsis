/**
 * @file Created Course View
 * @page 개설 수업 상세페이지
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
import i18n from "i18n";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";
import { isMaker } from "utils/duty";
import { isCourseMentor } from "utils/evaluationForm";
import { seasonStatus } from "utils/seasonStatus";
import { printPage } from "utils/printArea";
import style from "style/pages/courses/course.module.scss";

import _ from "lodash";
import EditorParser from "editor/EditorParser";
import Divider from "components/divider/Divider";
import Button from "components/button/Button";

import Table from "components/tableV2/Table";
import Popup from "components/popup/Popup";
import Loading from "components/loading/Loading";
import IconButton from "components/button/IconButton";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import CourseMetaInfo, { ConfirmedStatus } from "pages/courses/view/CourseMetaInfo";
import CourseCoverImage, {
  courseColorStyle,
} from "pages/courses/view/CourseCoverImage";
import useRegisterAlterSyllabusView from "hooks/useRegisterAlterSyllabusView";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import { COURSE_LIST_TAB, courseListPath } from "pages/courses/courseTabKeys";
import { TSeason } from "types/seasons";
import { limitText } from "pages/courses/courseLimit";

type Props = {};

const CoursePid = (props: Props) => {
  const { pid } = useParams<"pid">();
  const { currentSeason, currentUser, currentRegistration, currentSchool } =
    useAuth();
  const seasonState = seasonStatus(currentRegistration, currentSeason);
  const { SeasonAPI, SyllabusAPI } = useAPIv2();
  const navigate = useAppNavigate();

  const [isLoading, setIsLoading] = useState<boolean>(true);
  // Alter가 확인 카드로 강의계획서 세부 항목을 저장하면(save_syllabus_info) 계획서를 다시 읽는다.
  useEffect(() => onAlterRefresh("syllabus", () => setIsLoading(true)), []);
  const [syllabus, setSyllabus] = useState<any>();
  /** 이 수업의 학기. 계획서 양식과 교과 이름을 여기서 읽는다. */
  const [courseSeason, setCourseSeason] = useState<TSeason>();

  useRegisterAlterSyllabusView({
    enabled: !!syllabus && !isLoading,
    course: syllabus,
    formSyllabus: courseSeason?.formSyllabus,
  });

  const [confirmStatusPopupActive, setConfirmStatusPopupActive] =
    useState<boolean>(false);
  const [confirmedStatus, setConfirmedStatus] =
    useState<ConfirmedStatus>("notConfirmed");

  const metaItems = () => {
    const items = [];
    if (courseSeason?.subjects?.label) {
      items.push({
        label: _.join(courseSeason.subjects.label, "/"),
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
      { label: i18n.t("courses:meta.limit"), value: limitText(syllabus.limit) },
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

  useEffect(() => {
    if (!isLoading || !pid || !currentUser?._id || seasonState === "loading") return;
    let cancelled = false;
    (async () => {
      try {
        const { syllabus } = await SyllabusAPI.RSyllabus({ params: { _id: pid } });
        if (cancelled) return;
        const toList = () => navigate(courseListPath(COURSE_LIST_TAB.created), { replace: true });
        if (seasonState === "ready" && syllabus.season !== currentSeason._id) return toList();
        if (isCourseMentor(currentUser, syllabus, currentSchool?._id)) {
          return navigate("/courses/mentoring/" + syllabus._id, { replace: true });
        }
        if (!isMaker(currentUser, syllabus.user)) return toList();
        // 등록한 학기가 없으면 수업의 학기를 읽는다
        const season =
          seasonState === "ready" ? currentSeason : (await SeasonAPI.RSeason({ params: { _id: syllabus.season } })).season;
        if (cancelled) return;

        // is this syllabus fully confirmed?
        let confirmedCnt = 0;
        for (let teacher of syllabus?.teachers) {
          if (teacher.confirmed) {
            confirmedCnt += 1;
          }
        }
        setConfirmedStatus(
          confirmedCnt === 0
            ? "notConfirmed"
            : confirmedCnt === syllabus?.teachers.length
            ? "fullyConfirmed"
            : "semiConfirmed"
        );
        setSyllabus(syllabus);
        setCourseSeason(season);
        setIsLoading(false);
      } catch (err) {
        if (cancelled) return;
        ALERT_ERROR(err);
        navigate("/courses", { replace: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoading, pid, currentUser, currentSeason, seasonState]);

  return !isLoading ? (
    <>
      <div className={style.section}>
        <div
          className="syllabus-header"
          style={{
            fontSize: "12px",
            fontWeight: 500,
            marginBottom: "18px",
            display: "flex",
            color: "var(--accent-1)",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ wordBreak: "keep-all" }} title={i18n.t("courses:created.toList")}>
            <span>&nbsp;/&nbsp;</span>
            <span
              style={{ cursor: "pointer" }}
              onClick={() => {
                navigate(courseListPath(COURSE_LIST_TAB.created), { replace: true });
              }}
            >
              {i18n.t("courses:created.crumb", { name: syllabus?.classTitle })}
            </span>
          </div>
          <div className={style.no_print} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            {currentRegistration?.permissionSyllabusV2 && (
              <>
                <Button
                  type={"ghost"}
                  style={{
                    borderRadius: "4px",
                    height: "32px",
                    boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
                  }}
                  onClick={() => {
                    navigate(`/courses/edit/${pid}`, { replace: true });
                  }}
                  disabled={confirmedStatus !== "notConfirmed"}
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
                    if (window.confirm(i18n.t("courses:c.confirmDelete")) === true) {
                      SyllabusAPI.DSyllabus({ params: { _id: syllabus._id } })
                        .then(() => {
                          alert(SUCCESS_MESSAGE);
                          navigate(courseListPath(COURSE_LIST_TAB.created));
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
            <IconButton className={style.print_btn} icon="print" label={i18n.t("courses:c.print")} onClick={() => printPage(syllabus?.classTitle)} />
          </div>
        </div>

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
            <div className={style.title}>{syllabus.classTitle}</div>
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
        <EditorParser
          type="syllabus"
          auth="view"
          defaultValues={syllabus.info}
          data={courseSeason?.formSyllabus}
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
            data={syllabus.teachers}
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
                            setIsLoading(true);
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
                        if (syllabus?.count !== 0) {
                          alert(
                            i18n.t("courses:c.cantCancelConfirm")
                          );
                        } else {
                          SyllabusAPI.UCancleConfirmSyllabus({
                            params: { _id: syllabus?._id },
                          })
                            .then((res) => {
                              alert(SUCCESS_MESSAGE);
                              setIsLoading(true);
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
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
};

export default CoursePid;
