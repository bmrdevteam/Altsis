/**
 * @file Academy Page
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
import { useAppNavigate } from "hooks/useAppNavigate";
import useAPIv2 from "hooks/useAPIv2";

import style from "style/pages/owner/academy.module.scss";

// components
import Button from "components/button/Button";
import Divider from "components/divider/Divider";
import Table from "components/tableV2/Table";

import AddPopup from "./AddPopup";
import PublicTemplates from "./starter/PublicTemplates";
import aiStyle from "./tab/AISettings/Index.module.scss";
import Loading from "components/loading/Loading";

type Props = {};

const Academies = (props: Props) => {
  const navigate = useAppNavigate();
  const { AcademyAPI } = useAPIv2();

  /* document list */
  const [academyList, setAcademyList] = useState<any>([]);
  const [isLoading, setIsLoading] = useState(true);

  /* popup activation */
  const [addPopupActive, setAddPopupActive] = useState<boolean>(false);

  useEffect(() => {
    if (isLoading) {
      AcademyAPI.RAcademies()
        .then(({ academies }) => {
          setAcademyList(academies);
          setIsLoading(false);
        })
        .catch((err) => {
          alert("failed to load data");
        });
    }
    return () => {};
  }, [isLoading]);

  return !isLoading ? (
    <>
      <div className={style.section}>
        <div style={{ display: "flex", gap: "24px" }}>
          <div style={{ flex: "1 1 0" }}>
            <div className={style.title}>{i18n.t("owner:list.title")}</div>
          </div>
        </div>
        <Divider />
        <Button
          type={"ghost"}
          style={{
            borderRadius: "4px",
            height: "32px",
            boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
          }}
          onClick={() => {
            setAddPopupActive(true);
          }}
        >
          {i18n.t("owner:list.add")}
        </Button>
        <div style={{ marginTop: "24px" }}>
          <Table
            type="object-array"
            control
            data={academyList}
            defaultPageBy={10}
            header={[
              {
                text: "No",
                key: "tableRowIndex",
                type: "text",
                width: "48px",
                textAlign: "center",
              },
              {
                text: i18n.t("owner:col.academyId"),
                key: "academyId",
                type: "text",
              },
              {
                text: i18n.t("owner:col.academyName"),
                key: "academyName",
                type: "text",
              },
              {
                text: i18n.t("owner:col.adminId"),
                key: "adminId",
                type: "text",
              },
              {
                text: i18n.t("owner:col.adminName"),
                key: "adminName",
                type: "text",
              },

              {
                text: i18n.t("owner:col.status"),
                key: "isActivated",
                width: "120px",
                type: "status",
                status: {
                  false: { text: i18n.t("owner:state.deactivated"), color: "red" },
                  true: { text: i18n.t("owner:state.activated"), color: "green" },
                },
                textAlign: "center",
              },
              {
                text: i18n.t("owner:col.detail"),
                key: "detail",
                type: "button",
                onClick: (e: any) => {
                  navigate(`${e.academyId}`);
                },
                width: "80px",
                textAlign: "center",
                btnStyle: {
                  border: true,
                  color: "var(--accent-1)",
                  padding: "4px",
                  round: true,
                },
              },
            ]}
          />
        </div>
        {/* 공개 템플릿(#2798·#2801): 「전체」 템플릿 올리기·내리기·지우기, 학원의 공개 요청 */}
        <div className={aiStyle.root}>
          <PublicTemplates />
        </div>
      </div>
      {addPopupActive && (
        <AddPopup
          setPopupActive={setAddPopupActive}
          setIsLoading={setIsLoading}
        />
      )}
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
};

export default Academies;
