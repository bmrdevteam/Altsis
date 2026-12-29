/**
 * @file Seasons - Classrooms - UpdateBulkPopup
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
import React from "react";

// components
import Button from "components/button/Button";
import useAPIv2 from "hooks/useAPIv2";

type Props = {
  _id: string;
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
  classroomListRef: React.MutableRefObject<string[]>;
  setClassroomList: React.Dispatch<React.SetStateAction<string[]>>;
};

function Update(props: Props) {
  const { SeasonAPI } = useAPIv2();
  // 파일을 읽기 전에는 설정하지 않는다(#2562): 빈 목록을 그대로 보내 지금 강의실이 모두 지워졌다.
  const count = props.classroomListRef.current.length;

  return (
    <div style={{ marginTop: "24px" }}>
      <Button
        type={"ghost"}
        disabled={count === 0}
        onClick={() => {
          if (count === 0) return;
          if (!window.confirm(i18n.t("admin:seasons.classroom.replaceConfirm", { n: count }))) return;
          SeasonAPI.USeasonClassrooms({
            params: { _id: props._id },
            data: { classrooms: props.classroomListRef.current },
          })
            .then(({ season }: any) => {
              alert(SUCCESS_MESSAGE);
              props.setClassroomList(season.classrooms);
              props.setPopupActive(false);
            })
            .catch((err) => alert(messageFromResponse(err)));
        }}
        style={{
          borderRadius: "4px",
          height: "32px",
          boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
        }}
      >
        {i18n.t("admin:seasons.apply")}
      </Button>
    </div>
  );
}

export default Update;
