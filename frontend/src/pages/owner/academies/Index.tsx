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
import templateStyle from "components/template/template.module.scss";
import Table from "components/tableV2/Table";

import AcademyMark from "./AcademyMark";
import AddPopup from "./AddPopup";
import PublicTemplates from "./starter/PublicTemplates";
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
        <div className={style.head}>
          <h2 className={style.headTitle}>
            {i18n.t("owner:list.title")}
            <span className={style.headCount}>{academyList.length}</span>
          </h2>
          <button
            type="button"
            className={templateStyle.outlineBtn}
            onClick={() => {
              setAddPopupActive(true);
            }}
          >
            {i18n.t("owner:list.add")}
          </button>
        </div>
        <div style={{ marginTop: "12px" }}>
          <Table
            type="object-array"
            control
            data={academyList}
            defaultPageBy={10}
            header={[
              {
                text: i18n.t("owner:col.academyName"),
                key: "academyName",
                type: "text",
                card: "title",
                lead: (row) => <AcademyMark academy={row} />,
                render: (name, row) => (
                  <span className={style.nameCell}>
                    <AcademyMark academy={row} />
                    {name}
                  </span>
                ),
              },
              {
                text: i18n.t("owner:col.academyId"),
                key: "academyId",
                type: "text",
                card: "sub",
              },
              {
                text: i18n.t("owner:col.adminId"),
                key: "adminId",
                type: "text",
                card: "sub",
              },
              {
                text: i18n.t("owner:col.adminName"),
                key: "adminName",
                type: "text",
              },
              {
                text: i18n.t("owner:col.status"),
                key: "isActivated",
                card: "badge",
                width: "120px",
                type: "status",
                status: {
                  false: { text: i18n.t("owner:state.deactivated"), color: "red" },
                  true: { text: i18n.t("owner:state.activated"), color: "green", usual: true },
                },
                textAlign: "center",
              },
              {
                text: i18n.t("owner:col.detail"),
                key: "detail",
                card: "open",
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
        {/* 공개 템플릿(#2798·#2801): 「전체」 템플릿 올리기·내려받기·지우기 */}
        <PublicTemplates />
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
