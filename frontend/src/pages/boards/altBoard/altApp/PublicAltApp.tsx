import { messageFromResponse } from "hooks/_message";
import i18n from "i18n";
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
      setMessage(messageFromResponse(error, i18n.t("forms:misc.publicApp.cannotOpen")));
    });
  }, [token]);

  if (message) return <main style={{ padding: 24 }}><h1>{i18n.t("forms:app.fallback")}</h1><p role="alert">{message}</p></main>;
  if (!app) return <main style={{ padding: 24 }}>{i18n.t("forms:misc.publicApp.loading")}</main>;
  return (
    <main style={{ padding: 24, maxWidth: 960, margin: "0 auto", color: "var(--text-color-1)" }}>
      <p style={{ marginBottom: 4 }}>{i18n.t("forms:misc.publicApp.brand")}</p>
      <h1 style={{ marginTop: 0 }}>{app.title}</h1>
      {app.description && <p>{app.description}</p>}
      <p>{app.mode === "read" ? i18n.t("forms:misc.publicApp.readOnly") : i18n.t("forms:misc.publicApp.submitOnly")}</p>
      <AltAppFrame html={app.html || ""} publicToken={token} />
    </main>
  );
};

export default PublicAltApp;
