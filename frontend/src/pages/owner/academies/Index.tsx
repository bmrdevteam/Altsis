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
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

import style from "style/pages/owner/academy.module.scss";

// components
import { PanelButton } from "components/panel/Panel";
import { PageActions } from "components/sideMenu/PageHead";
import OwnerMenu from "pages/owner/OwnerMenu";
import Table from "components/tableV2/Table";

import AcademyMark from "./AcademyMark";
import AddPopup from "./AddPopup";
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
      <OwnerMenu current="academies">
        <PageActions count={academyList.length}>
          <PanelButton kind="primary" onClick={() => setAddPopupActive(true)}>
            {i18n.t("owner:action.add")}
          </PanelButton>
        </PageActions>
        <div>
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
      </OwnerMenu>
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
