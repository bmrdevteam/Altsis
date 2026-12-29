/**
 * @file Course View Popup
 * @page 수업 상세페이지 팝업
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
import { useAuth } from "contexts/authContext";

import style from "style/pages/courses/course.module.scss";

// components
import Divider from "components/divider/Divider";
import Popup from "components/popup/Popup";
import Table from "components/tableV2/Table";

import EditorParser from "editor/EditorParser";

import _ from "lodash";
import { useAppNavigate } from "hooks/useAppNavigate";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useRegisterAlterSyllabusView from "hooks/useRegisterAlterSyllabusView";

type Props = {
  setPopupActive: any;
  course: string;
  hideStudentList?: boolean;
};

const CourseView = (props: Props) => {
  const { currentSeason } = useAuth();
  const navigate = useAppNavigate();
  const { SyllabusAPI, EnrollmentAPI } = useAPIv2();

  const [confirmStatusPopupActive, setConfirmStatusPopupActive] =
    useState<boolean>(false);

  const [courseData, setCourseData] = useState<any>();
  const [confirmed, setConfirmed] = useState<boolean>(true);
  const [confirmedStatus, setConfirmedStatus] =
    useState<string>("notConfirmed");

  const [enrollments, setEnrollments] = useState<any[]>();

  useRegisterAlterSyllabusView({
    enabled: !!courseData,
    course: courseData,
    formSyllabus: currentSeason?.formSyllabus,
  });

  const categories = () => {
    return (
      <>
        {currentSeason?.subjects?.label && (
          <div className={style.category}>
            {_.join(currentSeason?.subjects.label, "/")}:{" "}
            {_.join(courseData.subject, "/")}
          </div>
        )}{" "}
        <div className={style.category}>
          {i18n.t("courses:view.classroom", { v: courseData.classroom || i18n.t("courses:c.none") })}
        </div>
        <div className={style.category}>
          {i18n.t("courses:view.time", {
            v: _.join(
              courseData.time.map((timeBlock: any) => timeBlock.label),
              ", "
            ),
          })}
        </div>
        <div className={style.category}>{i18n.t("courses:view.point", { v: courseData.point })}</div>
        <div className={style.category}>{i18n.t("courses:view.limit", { v: courseData.limit })}</div>
        <div className={style.category}>{i18n.t("courses:view.owner", { v: courseData.userName })}</div>
        <div className={style.category}>
          {i18n.t("courses:view.teacher", {
            v: _.join(
              courseData.teachers?.map((teacher: any) => teacher.userName),
              ", "
            ),
          })}
        </div>
        <div
          className={style.category}
          onClick={() => {
            setConfirmStatusPopupActive(true);
          }}
        >
          {i18n.t("courses:view.status", {
            v: i18n.t(
              confirmedStatus === "fullyConfirmed"
                ? "courses:c.confirmed"
                : confirmedStatus === "notConfirmed"
                ? "courses:c.notConfirmed"
                : "courses:c.confirming"
            ),
          })}
        </div>
      </>
    );
  };

  async function getCourse(_id: string) {
    try {
      const { syllabus } = await SyllabusAPI.RSyllabus({ params: { _id } });

      return syllabus;
    } catch (err) {
      ALERT_ERROR(err);
    }
  }

  useEffect(() => {
    if (courseData) {
      if (courseData.season !== currentSeason._id) {
        navigate("/courses", { replace: true });
      }
      // is this syllabus fully confirmed?
      for (let teacher of courseData.teachers) {
        if (!teacher.confirmed) {
          setConfirmed(false);
          break;
        }
      }
      const confirmedCnt = _.filter(courseData.teachers, {
        confirmed: true,
      }).length;
      setConfirmedStatus(
        confirmedCnt === 0
          ? "notConfirmed"
          : confirmedCnt === courseData.teachers.length
          ? "fullyConfirmed"
          : "semiConfirmed"
      );

      EnrollmentAPI.REnrollments({ query: { syllabus: props.course } }).then(
        ({ enrollments }: any) => {
          setEnrollments(enrollments);
        }
      );
    }

    return () => {};
  }, [courseData]);

  const ClassInfo = () => {
    return (
      <EditorParser
        type="syllabus"
        auth="view"
        defaultValues={courseData.info}
        data={currentSeason?.formSyllabus}
      />
    );
  };

  useEffect(() => {
    getCourse(props.course).then((res) => {
      setCourseData(res);
    });
    return () => {};
  }, []);

  return (
    courseData && (
      <Popup
        setState={props.setPopupActive}
        title={courseData.classTitle}
        closeBtn
        contentScroll
        style={{ width: "900px" }}
      >
        <div className={style.section}>
          <div className={style.categories_container}>
            <div className={style.categories}>{categories()}</div>
          </div>
          <Divider />
          <ClassInfo />
          <div style={{ height: "24px" }}></div>
          <Divider />
          {!props?.hideStudentList && (
            <>
              <Divider />
              <div style={{ height: "24px" }}></div>
              <div className={style.title}>{i18n.t("courses:view.students")}</div>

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
            </>
          )}

          {confirmStatusPopupActive && (
            <Popup
              setState={setConfirmStatusPopupActive}
              title={i18n.t("courses:c.confirmTitle")}
              closeBtn
            >
              <Table
                type="object-array"
                data={courseData.teachers}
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
      </Popup>
    )
  );
};

export default CourseView;
