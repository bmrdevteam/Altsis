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

// components
import Popup from "components/popup/Popup";
import Table from "components/tableV2/Table";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import {
  courseTodosCacheKey,
  invalidateCourseTodosCache,
} from "../courseTodosCache";

type Props = {
  setPopupActive: any;
  course: string;
  isMentor?: boolean;
  setIsLoading?: (value: boolean) => void;
};

const StatusPopup = (props: Props) => {
  const { currentUser, currentSchool, currentRegistration, currentSeason } =
    useAuth();
  const { SyllabusAPI } = useAPIv2();

  const [courseData, setCourseData] = useState<any>();

  const invalidateTodos = () => {
    const seasonId =
      currentRegistration?.season || currentSeason?._id || undefined;
    if (currentSchool?._id) {
      invalidateCourseTodosCache(
        courseTodosCacheKey(currentSchool._id, seasonId)
      );
    }
  };

  async function getCourse(_id: string) {
    try {
      const { syllabus } = await SyllabusAPI.RSyllabus({
        params: { _id: props.course },
      });
      return syllabus;
    } catch (err) {
      ALERT_ERROR(err);
    }
  }

  useEffect(() => {
    getCourse(props.course).then((syllabus) => {
      setCourseData(syllabus);
    });
    return () => {};
  }, []);

  return (
    courseData && (
      <Popup setState={props.setPopupActive} title={i18n.t("courses:c.confirmTitle")} closeBtn>
        <Table
          type="object-array"
          data={courseData?.teachers || []}
          header={[
            {
              text: "No",
              type: "text",
              key: "tableRowIndex",
              width: "48px",
              textAlign: "center",
            },

            {
              text: i18n.t("courses:c.teacherName"),
              key: "userName",
              type: "text",
              textAlign: "center",
            },
            {
              text: i18n.t("courses:c.teacherId"),
              key: "userId",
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
                  onClick: (e) => {
                    if (props.isMentor && e._id === currentUser._id) {
                      SyllabusAPI.UConfirmSyllabus({
                        params: { _id: props.course },
                      })
                        .then(() => {
                          alert(i18n.t("courses:c.done"));
                          invalidateTodos();
                          if (props.setIsLoading) {
                            e.confirmed = true;
                            props.setIsLoading(true);
                          }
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
                  onClick: (e) => {
                    if (props.isMentor && e._id === currentUser._id) {
                      SyllabusAPI.UCancleConfirmSyllabus({
                        params: { _id: props.course },
                      })
                        .then(() => {
                          alert(i18n.t("courses:c.done"));
                          invalidateTodos();
                          e.confirmed = false;
                          if (props.setIsLoading) {
                            props.setIsLoading(true);
                          }
                        })
                        .catch((err) => {
                          ALERT_ERROR(err);
                        });
                    }
                  },
                },
              },
            },
          ]}
        />
      </Popup>
    )
  );
};

export default StatusPopup;
