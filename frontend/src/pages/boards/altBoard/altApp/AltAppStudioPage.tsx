import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import { altAppClient } from "./altAppClient";
import AltAppStudio from "./AltAppStudio";

const AltAppStudioPage = () => {
  const { academyId = "", appToken = "" } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [formId, setFormId] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    altAppClient.run(appToken).then((app) => {
      if (!app?.isStaff) {
        navigate(`/${academyId}/apps/${appToken}`, { replace: true });
        return;
      }
      setFormId(app.formId || "");
    }).catch(() => setNotice("편집 화면을 열 수 없습니다."));
  }, [academyId, appToken, navigate]);

  if (notice) return <p style={{ padding: 24 }}>{notice}</p>;
  if (!formId) return <p style={{ padding: 24 }}>편집 화면을 준비하고 있어요.</p>;
  return (
    <AltAppStudio
      formId={formId}
      user={currentUser}
      onBack={() => navigate(`/${academyId}/apps/${appToken}`)}
    />
  );
};

export default AltAppStudioPage;
