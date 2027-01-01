import i18n from "i18n";
import { useEffect, useState } from "react";
import { useAppNavigate } from "hooks/useAppNavigate";

import style from "style/pages/archive.module.scss";

import { useAuth } from "contexts/authContext";
import useApi from "hooks/useApi";
import Loading from "components/loading/Loading";

type Props = {};

const Archive = (props: Props) => {
  const navigate = useAppNavigate();
  const { currentSchool } = useAuth();
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    if (isLoading) {
      if (currentSchool?._id && currentSchool.formArchive) {
        const myFormArchive = currentSchool.formArchive.filter(
          (form: any) => form.authStudent && form.authStudent !== "undefined"
        );
        if (myFormArchive.length !== 0) {
          navigate(myFormArchive[0].label, { replace: true });
        } else {
          setIsLoading(false);
        }
      } else {
        setIsLoading(false);
      }
    }
  }, [isLoading]);

  return !isLoading ? (
    <>
      <div className={style.section}>
        <div style={{ display: "flex", gap: "24px" }}>
          <div style={{ flex: "1 1 0" }}>
            <div className={style.title}>{i18n.t("pages:archive.title")}</div>
            <div className={style.description}>
              {i18n.t("pages:archive.emptyInfo")} <br />
              {i18n.t("pages:archive.askAdmin")}
            </div>
          </div>
        </div>
      </div>
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
};

export default Archive;
