import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import useSourceFileAPI, { academySiteUrl, TAcademySite } from "hooks/useSourceFileAPI";
import { SitesPublicRedirect } from "routes/redirects";
import SharedPage from "./SharedPage";
import { useCanonical, useHidden } from "./useHeadTag";

/**
 * 짧은 주소로 여는 홈페이지: /sites/<academyId>/<이름>, 대표는 /sites/<academyId>.
 * 그 주소의 홈페이지가 없으면 예전 「공개 웹사이트」로 넘긴다.
 */
const AcademySite = () => {
  const { academyId = "", "*": rest = "" } = useParams();
  const name = rest.replace(/\/+$/, "");
  const { RAcademySite } = useSourceFileAPI();
  /** null이면 그 주소의 홈페이지가 없다 */
  const [site, setSite] = useState<TAcademySite | null>();
  const nested = name.includes("/");

  useEffect(() => {
    let left = false;
    setSite(undefined);
    if (nested) return undefined;
    RAcademySite(academyId, name)
      .then((read) => !left && setSite(read))
      .catch(() => !left && setSite(null));
    return () => {
      left = true;
    };
  }, [academyId, name, nested, RAcademySite]);

  useHidden(!site?.searchable);
  useCanonical(site?.searchable ? academySiteUrl(academyId, name) : null);

  if (nested || site === null) return <SitesPublicRedirect />;
  return site ? <SharedPage html={site.html} /> : null;
};

export default AcademySite;
