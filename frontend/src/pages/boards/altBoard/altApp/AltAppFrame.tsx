import { useEffect, useMemo, useRef, useState } from "react";
import i18n from "i18n";
import { io, Socket } from "socket.io-client";
import {
  ALT_APP_EVENT,
  ALT_APP_IFRAME_SANDBOX,
  ALT_APP_RESPONSE,
  createAltAppToken,
  injectAltAppBridge,
  readAltAppRequest,
} from "./altAppBridge";
import { altAppClient } from "./altAppClient";

type Props = {
  html: string;
  formId?: string;
  publicToken?: string;
  user?: { _id?: string; userId?: string; userName?: string } | null;
};

const AltAppFrame = ({ html, formId, publicToken, user }: Props) => {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const token = useMemo(() => createAltAppToken(), [html, formId, publicToken]);
  const [status, setStatus] = useState(i18n.t("forms:app.frame.connecting"));
  const srcDoc = useMemo(() => injectAltAppBridge(html || "", token), [html, token]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    let socket: Socket | null = null;

    const postToApp = (data: unknown) => {
      frame.contentWindow?.postMessage(data, "*");
    };

    const onMessage = async (event: MessageEvent) => {
      if (event.source !== frame.contentWindow) return;
      const request = readAltAppRequest(event.data, token);
      if (!request) return;
      try {
        const result = await handleRequest(request.method, request.payload);
        postToApp({
          type: ALT_APP_RESPONSE,
          token,
          requestId: request.requestId,
          ok: true,
          result,
        });
        if (request.method !== "auth.getUser") setStatus(i18n.t("forms:app.frame.connected"));
      } catch (error) {
        const responseMessage = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
        const message = responseMessage || (error instanceof Error ? error.message : i18n.t("forms:app.frame.rejected"));
        setStatus(message);
        postToApp({
          type: ALT_APP_RESPONSE,
          token,
          requestId: request.requestId,
          ok: false,
          message,
        });
      }
    };

    const handleRequest = async (method: string, payload: Record<string, unknown>) => {
      if (method === "auth.getUser") {
        if (publicToken) return { role: "anonymous" };
        return {
          _id: user?._id || "",
          userId: user?.userId || "",
          userName: user?.userName || "",
        };
      }
      if (!formId && !publicToken) throw new Error(i18n.t("forms:app.frame.noApp"));
      if (method === "data.select") {
        const query = (payload.query || {}) as Record<string, unknown>;
        const params = {
          ...query,
          collection: payload.collection,
          filters: JSON.stringify(query.filters || []),
        };
        const listed = publicToken
          ? await altAppClient.publicRecords(publicToken, params)
          : await altAppClient.records(formId!, params);
        return { records: listed?.records || [] };
      }
      if (method === "data.insert") {
        const body = { collection: payload.collection, data: payload.data };
        if (publicToken) return altAppClient.publicCreate(publicToken, body);
        return altAppClient.createRecord(formId!, body);
      }
      if (method === "data.update") {
        if (publicToken) throw new Error(i18n.t("forms:app.frame.noPermission"));
        return altAppClient.updateRecord(formId!, String(payload.id), { data: payload.data });
      }
      if (method === "data.delete") {
        if (publicToken) throw new Error(i18n.t("forms:app.frame.noPermission"));
        return altAppClient.deleteRecord(formId!, String(payload.id));
      }
      if (method === "storage.getUrl") {
        const signed = publicToken
          ? await altAppClient.publicAssetUrl(publicToken, String(payload.fileId))
          : await altAppClient.assetUrl(formId!, String(payload.fileId));
        const url = signed?.url || signed?.preSignedUrl || "";
        if (!url) throw new Error(i18n.t("forms:app.frame.cannotOpen"));
        return { url, expiresAt: signed?.expiresAt };
      }
      if (method === "storage.delete") {
        if (publicToken) throw new Error(i18n.t("forms:app.frame.noPermission"));
        return altAppClient.deleteAsset(formId!, String(payload.fileId));
      }
      if (method === "storage.upload") {
        const buffer = payload.buffer as ArrayBuffer;
        if (!buffer || buffer.byteLength > 8 * 1024 * 1024) throw new Error(i18n.t("forms:app.frame.tooLarge"));
        const file = new File([buffer], String(payload.name || "file"), {
          type: String(payload.type || "application/octet-stream"),
        });
        if (publicToken) {
          return altAppClient.publicUpload(publicToken, {
            name: file.name,
            type: file.type,
            buffer,
          });
        }
        return altAppClient.upload(formId!, file, String(payload.purpose || "upload"));
      }
      throw new Error(i18n.t("forms:app.frame.unsupported"));
    };

    window.addEventListener("message", onMessage);
    frame.srcdoc = srcDoc;
    socket = io(`${process.env.REACT_APP_SERVER_URL}`, {
      path: "/io/alt-app",
      withCredentials: !publicToken,
    });
    socket.on("connect", () => {
      setStatus(i18n.t("forms:app.frame.connected"));
      const emit = publicToken
        ? socket?.emit("subscribePublic", { token: publicToken })
        : socket?.emit("subscribe", { formId });
      void emit;
    });
    socket.on("connect_error", () => setStatus(i18n.t("forms:app.frame.disconnected")));
    socket.on("alt-app:change", (change: { event: string; record: { collection?: string } }) => {
      postToApp({ type: ALT_APP_EVENT, token, event: change.event, record: change.record });
    });
    socket.io.on("reconnect_attempt", () => setStatus(i18n.t("forms:app.frame.reconnecting")));

    return () => {
      window.removeEventListener("message", onMessage);
      socket?.disconnect();
      frame.srcdoc = "about:blank";
    };
  }, [formId, publicToken, srcDoc, token, user?._id, user?.userId, user?.userName]);

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: 480, gap: 8 }}>
      <div role="status" style={{ fontSize: 13, color: "var(--text-color-2)" }}>
        {status}
      </div>
      <iframe
        ref={frameRef}
        title={i18n.t("forms:app.fallback")}
        sandbox={ALT_APP_IFRAME_SANDBOX}
        style={{ width: "100%", minHeight: 640, border: "1px solid var(--border-color)", borderRadius: 8, background: "var(--background-color-1)" }}
      />
    </div>
  );
};

export default AltAppFrame;
