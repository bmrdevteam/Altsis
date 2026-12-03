import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { altAppClient } from "./altAppClient";

const AltAppShortLink = () => {
  const { academyId = "", shortCode = "" } = useParams();
  const navigate = useNavigate();

  useEffect(() => {
    altAppClient.short(shortCode).then((app) => {
      if (app?.runnerToken) navigate(`/${academyId}/apps/${app.runnerToken}`, { replace: true });
      else navigate(`/${academyId}/my-apps`, { replace: true });
    }).catch(() => navigate(`/${academyId}/my-apps`, { replace: true }));
  }, [academyId, shortCode, navigate]);

  return <p style={{ padding: 24 }}>앱으로 이동하는 중</p>;
};

export default AltAppShortLink;
