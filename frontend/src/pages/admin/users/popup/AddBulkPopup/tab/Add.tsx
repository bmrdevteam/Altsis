/**
 * @file User Add Bulk Popup Tab Item - Add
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
import React, { useState, useEffect } from "react";
import style from "style/pages/admin/schools.module.scss";

// components
import Button from "components/button/Button";
import Loading from "components/loading/Loading";
import Callout from "components/callout/Callout";

// functions
import useAPIv2 from "hooks/useAPIv2";
import { MESSAGE } from "hooks/_message";
import Popup from "components/popup/Popup";
import Progress from "components/progress/Progress";

type Props = {
  userListRef: React.MutableRefObject<any[]>;
  invalidUserCntRef: React.MutableRefObject<number>;
  schoolListRef: React.MutableRefObject<
    {
      _id: string;
      schoolId: string;
      schoolName: string;
      tableRowChecked: boolean;
    }[]
  >;
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
};

function Add(props: Props) {
  const { UserAPI } = useAPIv2();
  const [refresh, setRefresh] = useState<boolean>(false);

  const [failedUserList, setFailedUserList] = useState<
    { userId: string; message: string }[]
  >([]);
  const [ratio, setRatio] = useState<number>(0);

  const [isStatusPopupActive, setIsStatusPopupActive] =
    useState<boolean>(false);

  /** 누르기 전에 몇 명이 어느 학교로 들어가는지 보인다 */
  const count = props.userListRef.current.length;
  const schoolNames = props.schoolListRef.current.filter((school) => school.tableRowChecked).map((school) => school.schoolName);

  const onClickAddBulkHandler = async () => {
    setIsStatusPopupActive(true);

    const schools = props.schoolListRef.current
      ?.filter((school) => school.tableRowChecked)
      .map((school) => {
        return {
          school: school._id,
          schoolId: school.schoolId,
          schoolName: school.schoolName,
        };
      });

    const addedUserList = [];
    const failedUserList = [];
    for (let i = 0; i < props.userListRef.current.length; i++) {
      try {
        const { user } = await UserAPI.CUser({
          data: {
            ...props.userListRef.current[i],
            schools,
            auth: "member",
          },
        });
        addedUserList.push(user);
      } catch (err: any) {
        failedUserList.push({
          userId: props.userListRef.current[i].userId,
          message:
            MESSAGE.get(err.response?.data?.message ?? "") ??
            i18n.t("admin:c.unknownError"),
        });
      } finally {
        setRatio((i + 1) / props.userListRef.current.length);
      }
    }
    // props.addUserList(addedUserList);
    setFailedUserList(failedUserList);
  };

  useEffect(() => {
    if (refresh) {
      setTimeout(() => {
        setRefresh(false);
      }, 500);
    }
  }, [refresh]);

  return !refresh ? (
    <>
      <div className={style.popup}>
        <div style={{ marginTop: "24px" }}>
          {props.invalidUserCntRef.current !== 0 && (
            <Callout
              type="error"
              showIcon
              title={i18n.t(props.invalidUserCntRef.current === 1 ? "admin:users.bulk.needFixOne" : "admin:users.bulk.needFixMany", { n: props.invalidUserCntRef.current })}
            />
          )}
        </div>
        <div className={style.description}>
          {count === 0
            ? i18n.t("admin:users.bulk.noFile")
            : `${i18n.t(count === 1 ? "admin:users.bulk.peopleOne" : "admin:users.bulk.peopleMany", { n: count })} · ${
                schoolNames.join(", ") || i18n.t("admin:users.bulk.noSchool")
              }`}
        </div>
        <div>
          <Button
            type={"ghost"}
            disabled={count === 0 || props.invalidUserCntRef.current !== 0}
            onClick={onClickAddBulkHandler}
            disableOnclick
            style={{
              borderRadius: "4px",
              height: "32px",
              boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
              marginTop: "24px",
            }}
          >
            {i18n.t("admin:c.create")}
          </Button>
        </div>
      </div>
      {isStatusPopupActive && (
        <Popup
          setState={() => {}}
          style={{ maxWidth: "640px", width: "100%" }}
          title={i18n.t("admin:users.bulk.title")}
          contentScroll
        >
          <div className={style.popup}>
            <Progress value={ratio} style={{ margin: "12px 0px" }} />
            {failedUserList.length > 0 && (
              <Callout
                type="error"
                style={{ whiteSpace: "pre" }}
                title={i18n.t("admin:c.unsaved")}
                description={failedUserList
                  .map(({ userId, message }) => `${userId}: ${message}`)
                  .join("\n")}
              />
            )}
            {ratio === 1 && (
              <div>
                <Button
                  type={"ghost"}
                  onClick={() => {
                    props.setIsLoading(true);
                    props.setPopupActive(false);
                  }}
                  style={{
                    borderRadius: "4px",
                    height: "32px",
                    boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
                    marginTop: "24px",
                  }}
                >
                  {i18n.t("admin:c.ok")}
                </Button>
              </div>
            )}
          </div>
        </Popup>
      )}
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
}

export default Add;
