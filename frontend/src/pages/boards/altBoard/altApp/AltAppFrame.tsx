import { useEffect, useMemo, useRef, useState } from "react";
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
  const [status, setStatus] = useState("실시간 연결 중");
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
        if (request.method !== "auth.getUser") setStatus("실시간 연결됨");
      } catch (error) {
        const responseMessage = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
        const message = responseMessage || (error instanceof Error ? error.message : "요청이 거절되었습니다.");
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
      if (!formId && !publicToken) throw new Error("앱이 없습니다.");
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
        if (publicToken) throw new Error("권한이 없습니다.");
        return altAppClient.updateRecord(formId!, String(payload.id), { data: payload.data });
      }
      if (method === "data.delete") {
        if (publicToken) throw new Error("권한이 없습니다.");
        return altAppClient.deleteRecord(formId!, String(payload.id));
      }
      if (method === "storage.getUrl") {
        const signed = publicToken
          ? await altAppClient.publicAssetUrl(publicToken, String(payload.fileId))
          : await altAppClient.assetUrl(formId!, String(payload.fileId));
        const url = signed?.url || signed?.preSignedUrl || "";
        if (!url) throw new Error("파일을 열 수 없습니다.");
        return { url, expiresAt: signed?.expiresAt };
      }
      if (method === "storage.delete") {
        if (publicToken) throw new Error("권한이 없습니다.");
        return altAppClient.deleteAsset(formId!, String(payload.fileId));
      }
      if (method === "storage.upload") {
        const buffer = payload.buffer as ArrayBuffer;
        if (!buffer || buffer.byteLength > 8 * 1024 * 1024) throw new Error("파일이 너무 큽니다.");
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
      throw new Error("지원하지 않는 요청입니다.");
    };

    window.addEventListener("message", onMessage);
    frame.srcdoc = srcDoc;
    socket = io(`${process.env.REACT_APP_SERVER_URL}`, {
      path: "/io/alt-app",
      withCredentials: !publicToken,
    });
    socket.on("connect", () => {
      setStatus("실시간 연결됨");
      const emit = publicToken
        ? socket?.emit("subscribePublic", { token: publicToken })
        : socket?.emit("subscribe", { formId });
      void emit;
    });
    socket.on("connect_error", () => setStatus("실시간 연결이 끊겼습니다. 다시 연결합니다."));
    socket.on("alt-app:change", (change: { event: string; record: { collection?: string } }) => {
      postToApp({ type: ALT_APP_EVENT, token, event: change.event, record: change.record });
    });
    socket.io.on("reconnect_attempt", () => setStatus("다시 연결하는 중"));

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
        title="웹앱"
        sandbox={ALT_APP_IFRAME_SANDBOX}
        style={{ width: "100%", minHeight: 640, border: "1px solid var(--border-color)", borderRadius: 8, background: "var(--background-color-1)" }}
      />
    </div>
  );
};

export default AltAppFrame;
