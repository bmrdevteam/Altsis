/**
 * @file Enroll Bulk Popup
 * @page 멘토링 수업 상세페이지 - 일괄 수강신청 팝업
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
import { useState, useRef } from "react";
import { useAuth } from "contexts/authContext";

// components
import Popup from "components/popup/Popup";
import { PanelButton } from "components/panel/Panel";
import Table from "components/tableV2/Table";

import _ from "lodash";
import Button from "components/button/Button";
import useAPIv2 from "hooks/useAPIv2";
import { MESSAGE } from "hooks/_message";
import Progress from "components/progress/Progress";
import Callout from "components/callout/Callout";
import { selectableUsers } from "components/userActivation/userActivation";
type Props = {
  setPopupActive: any;
  courseData: any;
  setIsEnrollmentListLoading: any;
};

const EnrollBulkPopup = (props: Props) => {
  const { currentSeason } = useAuth();
  const { EnrollmentAPI } = useAPIv2();

  const selectRef = useRef<any[]>([]);

  const [progressPopupActive, setProgressPopupActive] =
    useState<boolean>(false);

  const [ratio, setRatio] = useState<number>(0);
  const [failedList, setFailedList] = useState<
    { userName: string; message: string }[]
  >([]);

  const onClickSubmitHandler = async () => {
    if (selectRef.current.length === 0) {
      return alert(i18n.t("courses:bulk.pickFirst"));
    }

    setProgressPopupActive(true);

    const failedList: { userName: string; message: string }[] = [];

    for (let i = 0; i < selectRef.current.length; i++) {
      try {
        await EnrollmentAPI.CEnrollment({
          data: {
            registration: selectRef.current[i]._id,
            syllabus: props.courseData._id,
          },
        });
      } catch (err: any) {
        failedList.push({
          userName: selectRef.current[i].userName,
          message:
            MESSAGE.get(err.response?.data?.message ?? "UNKNOWN") ??
            i18n.t("courses:bulk.unknownError"),
        });
      } finally {
        setRatio((i + 1) / selectRef.current.length);
      }
    }
    setFailedList(failedList);
  };

  return (
    <>
      <Popup
        setState={props.setPopupActive}
        closeBtn
        title={i18n.t("courses:bulk.pickTitle")}
        contentScroll
        headActions={
          <PanelButton kind="primary" onClick={onClickSubmitHandler}>
            {i18n.t("courses:bulk.invite")}
          </PanelButton>
        }
      >
        <Table
          data={selectableUsers(
            // 수강 초대는 학생만(#2559): 교사·학부모까지 보였다
            (currentSeason?.registrations || []).filter((reg: any) => reg.role === "student"),
            (reg) => reg.user
          )}
          type="object-array"
          control
          defaultPageBy={50}
          onChange={(value: any[]) => {
            selectRef.current = _.filter(value, {
              tableRowChecked: true,
            });
          }}
          header={[
            {
              text: "checkbox",
              key: "",
              type: "checkbox",
              width: "48px",
            },
            {
              text: i18n.t("courses:bulk.role"),
              key: "role",
              textAlign: "center",
              type: "status",
              status: {
                teacher: { text: i18n.t("courses:bulk.teacher"), color: "blue" },
                student: { text: i18n.t("courses:bulk.student"), color: "orange" },
              },
            },
            {
              text: i18n.t("courses:c.grade"),
              key: "grade",
              type: "text",
              textAlign: "center",
              whiteSpace: "pre",
            },
            {
              text: i18n.t("courses:c.name"),
              key: "userName",
              type: "text",
              textAlign: "center",
              whiteSpace: "pre",
            },
            {
              text: "ID",
              key: "userId",
              type: "text",
              textAlign: "center",
              whiteSpace: "pre",
            },
            {
              text: i18n.t("courses:bulk.group"),
              key: "group",
              type: "text",
              textAlign: "center",
              whiteSpace: "pre",
            },
            {
              text: i18n.t("courses:bulk.teacherId"),
              key: "teacherId",
              type: "text",
              textAlign: "center",
              whiteSpace: "pre",
            },
            {
              text: i18n.t("courses:bulk.teacherName"),
              key: "teacherName",
              type: "text",
              textAlign: "center",
              whiteSpace: "pre",
            },
          ]}
        />
      </Popup>

      {progressPopupActive && (
        <Popup
          setState={() => {}}
          style={{ maxWidth: "640px", width: "100%" }}
          title={i18n.t("courses:bulk.progressTitle")}
          contentScroll
        >
          <div>
            <Progress value={ratio} style={{ margin: "12px 0px" }} />
            {failedList.length > 0 && (
              <Callout
                type="error"
                style={{ whiteSpace: "pre" }}
                title={i18n.t("courses:bulk.failed")}
                description={failedList
                  .map(({ userName, message }) => `${userName}: ${message}`)
                  .join("\n")}
              />
            )}
            {ratio === 1 && (
              <div>
                <Button
                  type={"ghost"}
                  onClick={() => {
                    props.setIsEnrollmentListLoading(true);
                    props.setPopupActive(false);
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

export default EnrollBulkPopup;
