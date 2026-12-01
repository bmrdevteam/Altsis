import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { altAppClient } from "pages/boards/altBoard/altApp/altAppClient";
import AltAppFrame from "pages/boards/altBoard/altApp/AltAppFrame";

const PublicAltApp = () => {
  const { token = "" } = useParams();
  const [app, setApp] = useState<{ title?: string; html?: string; description?: string; mode?: string } | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) return;
    altAppClient.publicDetail(token).then(setApp).catch((error) => {
      setMessage(error?.response?.data?.message || "앱을 열 수 없습니다.");
    });
  }, [token]);

  if (message) return <main style={{ padding: 24 }}><h1>웹앱</h1><p role="alert">{message}</p></main>;
  if (!app) return <main style={{ padding: 24 }}>불러오는 중</main>;
  return (
    <main style={{ padding: 24, maxWidth: 960, margin: "0 auto", color: "var(--text-color-1)" }}>
      <p style={{ marginBottom: 4 }}>ALTSIS 공개 앱</p>
      <h1 style={{ marginTop: 0 }}>{app.title}</h1>
      {app.description && <p>{app.description}</p>}
      <p>{app.mode === "read" ? "이 주소에서는 기록을 볼 수만 있습니다." : "이 주소에서는 새 기록만 남길 수 있습니다."}</p>
      <AltAppFrame html={app.html || ""} publicToken={token} />
    </main>
  );
};

export default PublicAltApp;
