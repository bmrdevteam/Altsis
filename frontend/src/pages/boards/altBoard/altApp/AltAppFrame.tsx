import { useEffect, useMemo, useRef } from "react";
import { io, Socket } from "socket.io-client";
import {
  ALT_APP_EVENT,
  ALT_APP_HIGHLIGHT,
  ALT_APP_IFRAME_SANDBOX,
  ALT_APP_READY,
  ALT_APP_RESPONSE,
  createAltAppToken,
  injectAltAppBridge,
  readAltAppRequest,
} from "./altAppBridge";
import { altAppClient } from "./altAppClient";

type AppMeta = {
  title?: string;
  boardName?: string;
  roleLabel?: string;
};

type Props = {
  html: string;
  formId?: string;
  publicToken?: string;
  user?: { _id?: string; userId?: string; userName?: string } | null;
  /** 저장하지 않는 예시 데이터로만 미리본다. */
  preview?: boolean;
  bare?: boolean;
  /** 부모 높이를 꽉 채운다. 전체 화면 실행기에서 쓴다. */
  fill?: boolean;
  highlightSelectors?: string[];
  highlightKey?: number;
  appMeta?: AppMeta;
};

type SampleRecord = {
  _id: string;
  collection: string;
  data: Record<string, unknown>;
  createdAt: string;
  createdByName: string;
};

const sampleFields = (collection: string): Record<string, unknown>[] => {
  if (collection === "entries") {
    return [
      { title: "어린 왕자", author: "생텍쥐페리", note: "소중한 것은 눈에 보이지 않아요." },
      { title: "불편한 편의점", author: "김호연", note: "따뜻한 장면을 다시 읽고 싶어요." },
    ];
  }
  if (collection === "votes") return [{ choice: "현장학습" }, { choice: "영화 감상" }];
  if (collection === "answers") {
    return [{ question: "물은 몇 도에서 끓나요?", choice: "100도", correct: "맞음" }];
  }
  if (collection === "logs") {
    return [{ title: "식초와 베이킹소다", observation: "거품이 올라왔어요.", result: "기체가 생겼습니다." }];
  }
  return [{ title: "예시" }];
};

const AltAppFrame = ({ html, formId, publicToken, user, preview, bare, fill, appMeta, highlightSelectors }: Props) => {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const samples = useRef<Record<string, SampleRecord[]>>({});
  const highlightRef = useRef<string[]>(highlightSelectors || []);
  highlightRef.current = highlightSelectors || [];
  const token = useMemo(() => createAltAppToken(), [html, formId, publicToken, preview]);
  const srcDoc = useMemo(() => injectAltAppBridge(html || "", token), [html, token]);

  useEffect(() => {
    samples.current = {};
  }, [html]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    let socket: Socket | null = null;

    const postToApp = (data: unknown) => {
      frame.contentWindow?.postMessage(data, "*");
    };

    const ensureSamples = (collection: string) => {
      if (!samples.current[collection]) {
        samples.current[collection] = sampleFields(collection).map((data, index) => ({
          _id: `sample-${collection}-${index + 1}`,
          collection,
          data,
          createdAt: new Date().toISOString(),
          createdByName: "미리보기",
        }));
      }
      return samples.current[collection];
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
      } catch (error) {
        const responseMessage = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
        const message = responseMessage || (error instanceof Error ? error.message : "요청이 거절되었습니다.");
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
          userName: user?.userName || (preview ? "김선생" : ""),
        };
      }
      if (method === "context") {
        return {
          user: {
            name: user?.userName || (preview ? "김선생" : ""),
            role: appMeta?.roleLabel || (preview ? "선생님" : "학생"),
          },
          app: { title: appMeta?.title || "" },
          board: { name: appMeta?.boardName || "" },
        };
      }
      if (method === "members") {
        if (preview || !formId) {
          return {
            members: [
              { name: "김선생", role: "선생님" },
              { name: "이학생", role: "학생" },
            ],
          };
        }
        return altAppClient.members(formId);
      }
      if (method === "ai.ask") {
        if (preview || !formId) {
          return { text: "미리보기에서는 예시만 답합니다. 게시하면 내가 남긴 내용만 보고 답해요." };
        }
        return altAppClient.ask(formId, String(payload.prompt || ""));
      }
      if (preview) return previewData(method, payload);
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

    const previewData = async (method: string, payload: Record<string, unknown>) => {
      const collection = String(payload.collection || "entries");
      if (method === "data.select") {
        return { records: ensureSamples(collection) };
      }
      if (method === "data.insert") {
        const record: SampleRecord = {
          _id: `sample-${Date.now()}`,
          collection,
          data: (payload.data && typeof payload.data === "object" ? payload.data : {}) as Record<string, unknown>,
          createdAt: new Date().toISOString(),
          createdByName: "미리보기",
        };
        ensureSamples(collection).unshift(record);
        return { record };
      }
      if (method === "data.update" || method === "data.delete") {
        return { ok: true };
      }
      throw new Error("미리보기에서는 파일을 올리지 않습니다.");
    };

    window.addEventListener("message", onMessage);
    const showHighlight = () => {
      const selectors = highlightRef.current;
      if (!selectors.length) return;
      frame.contentWindow?.postMessage({
        type: ALT_APP_HIGHLIGHT,
        token,
        selectors,
      }, "*");
    };
    const onReady = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow) return;
      const data = event.data as { type?: string; token?: string } | null;
      if (!data || data.type !== ALT_APP_READY || data.token !== token) return;
      showHighlight();
    };
    window.addEventListener("message", onReady);
    frame.srcdoc = srcDoc;
    if (!preview && (formId || publicToken)) {
      socket = io(`${process.env.REACT_APP_SERVER_URL}`, {
        path: "/io/alt-app",
        withCredentials: !publicToken,
      });
      socket.on("connect", () => {
        const emit = publicToken
          ? socket?.emit("subscribePublic", { token: publicToken })
          : socket?.emit("subscribe", { formId });
        void emit;
      });
      socket.on("alt-app:change", (change: { event: string; record: { collection?: string } }) => {
        postToApp({ type: ALT_APP_EVENT, token, event: change.event, record: change.record });
      });
    }

    return () => {
      window.removeEventListener("message", onReady);
      window.removeEventListener("message", onMessage);
      socket?.disconnect();
      frame.srcdoc = "about:blank";
    };
  }, [appMeta?.boardName, appMeta?.roleLabel, appMeta?.title, formId, preview, publicToken, srcDoc, token, user?._id, user?.userId, user?.userName]);

  return (
    <iframe
      ref={frameRef}
      title={appMeta?.title || "앱"}
      sandbox={ALT_APP_IFRAME_SANDBOX}
      style={{
        width: "100%",
        height: fill ? "100%" : bare ? "calc(100vh - 168px)" : preview ? "100%" : undefined,
        minHeight: fill ? 0 : bare ? "calc(100vh - 168px)" : 640,
        border: bare || preview ? 0 : "1px solid var(--border-color)",
        borderRadius: bare || preview ? 0 : 8,
        background: "#fff",
      }}
    />
  );
};

export default AltAppFrame;
