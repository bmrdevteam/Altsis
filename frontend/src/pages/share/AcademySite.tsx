import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import useSourceFileAPI, { academySiteUrl, TAcademySite } from "hooks/useSourceFileAPI";
import SharedPage from "./SharedPage";
import { useCanonical, useHidden } from "./useHeadTag";
import style from "./sharedSite.module.scss";

/** 짧은 주소로 여는 홈페이지: /sites/<academyId>/<이름>, 대표는 /sites/<academyId> */
const AcademySite = () => {
  const { academyId = "", "*": rest = "" } = useParams();
  const name = rest.replace(/\/+$/, "");
  const { t } = useTranslation("editor");
  const { RAcademySite } = useSourceFileAPI();
  /** null이면 그 주소의 홈페이지가 없다 */
  const [site, setSite] = useState<TAcademySite | null>();

  useEffect(() => {
    let left = false;
    setSite(undefined);
    RAcademySite(academyId, name)
      .then((read) => !left && setSite(read))
      .catch(() => !left && setSite(null));
    return () => {
      left = true;
    };
  }, [academyId, name, RAcademySite]);

  useHidden(!site?.searchable);
  useCanonical(site?.searchable ? academySiteUrl(academyId, name) : null);

  if (site === null) {
    return (
      <p className={style.notice} role="alert">
        {t("share.closed")}
      </p>
    );
  }
  return site ? <SharedPage html={site.html} /> : null;
};

export default AcademySite;
