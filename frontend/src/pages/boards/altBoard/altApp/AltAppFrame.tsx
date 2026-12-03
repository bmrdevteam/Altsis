import { useEffect, useMemo, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import {
  ALT_APP_EVENT,
  ALT_APP_HIGHLIGHT,
  ALT_APP_IFRAME_SANDBOX,
  ALT_APP_READY,
  ALT_APP_RESPONSE,
  bridgeErrorParts,
  createAltAppToken,
  injectAltAppBridge,
  readAltAppRequest,
} from "./altAppBridge";
import {
  droppedFieldIssue,
  findPreviewCollection,
  missingCollectionIssue,
  previewRecordData,
  PreviewCollection,
  PreviewIssue,
} from "./previewRecords";
import { altAppClient } from "./altAppClient";
import { parseAppPolicy } from "./appPolicy";
import style from "./appStudio.module.scss";

type AppMeta = {
  title?: string;
  boardName?: string;
  roleLabel?: string;
};

type Props = {
  html: string;
  formId?: string;
  publicToken?: string;
  runnerToken?: string;
  user?: { _id?: string; userId?: string; userName?: string } | null;
  /** 저장하지 않는 예시 데이터로만 미리본다. */
  preview?: boolean;
  bare?: boolean;
  /** 부모 높이를 꽉 채운다. 전체 화면 실행기에서 쓴다. */
  fill?: boolean;
  highlightSelectors?: string[];
  highlightKey?: number;
  appMeta?: AppMeta;
  /** 미리보기에서 서버와 같은 기록 칸으로 검사한다. */
  collections?: PreviewCollection[];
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

type ConsentKind = "camera" | "geolocation";

function urlBase64ToUint8Array(value: string) {
  const padded = `${value}${"=".repeat((4 - (value.length % 4)) % 4)}`.replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(padded);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

async function capturePhoto(formId: string) {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
  try {
    const video = document.createElement("video");
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    await new Promise((resolve) => window.setTimeout(resolve, 350));
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) throw new Error("사진을 만들지 못했습니다.");
    const file = new File([blob], "photo.jpg", { type: "image/jpeg" });
    const saved = await altAppClient.upload(formId, file, "photo");
    const fileId = saved?.assetId || saved?._id;
    if (!fileId) throw new Error("사진을 저장하지 못했습니다.");
    return { fileId: String(fileId) };
  } finally {
    stream.getTracks().forEach((track) => track.stop());
  }
}

async function readLocation() {
  if (!navigator.geolocation) throw new Error("이 브라우저에서는 위치를 쓸 수 없어요.");
  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, () => reject(new Error("위치를 가져오지 못했습니다.")), {
      enableHighAccuracy: false,
      timeout: 8000,
      maximumAge: 60000,
    });
  });
  return {
    latitude: Math.round(position.coords.latitude * 10000) / 10000,
    longitude: Math.round(position.coords.longitude * 10000) / 10000,
  };
}

const AltAppFrame = ({ html, formId, publicToken, runnerToken, user, preview, bare, fill, appMeta, highlightSelectors, collections }: Props) => {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const samples = useRef<Record<string, SampleRecord[]>>({});
  const collectionsRef = useRef<PreviewCollection[]>(collections || []);
  collectionsRef.current = collections || [];
  const [previewNotes, setPreviewNotes] = useState<PreviewIssue[]>([]);
  const highlightRef = useRef<string[]>(highlightSelectors || []);
  highlightRef.current = highlightSelectors || [];
  const [ask, setAsk] = useState<null | { kind: ConsentKind; done: (ok: boolean) => void }>(null);
  const consentWait = useRef<(kind: ConsentKind) => Promise<boolean>>(async () => false);
  consentWait.current = (kind) => new Promise((resolve) => {
    const storageKey = `altsis-app-consent:${formId || publicToken || "preview"}:${kind}`;
    try {
      if (window.localStorage.getItem(storageKey) === "yes") {
        resolve(true);
        return;
      }
    } catch {
      /* 저장소를 못 열면 매번 묻는다. */
    }
    setAsk({
      kind,
      done: (ok) => {
        if (ok) {
          try { window.localStorage.setItem(storageKey, "yes"); } catch { /* ignore */ }
        }
        setAsk(null);
        resolve(ok);
      },
    });
  });
  const token = useMemo(() => createAltAppToken(), [html, formId, publicToken, preview]);
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const srcDoc = useMemo(
    () => injectAltAppBridge(html || "", token, { origin }),
    [html, origin, token]
  );
  const policy = useMemo(() => parseAppPolicy(html || ""), [html]);
  const allow = [
    policy.permissions.includes("camera") ? "camera" : "",
    policy.permissions.includes("geolocation") ? "geolocation" : "",
  ].filter(Boolean).join("; ");
  const notices = [
    policy.permissions.includes("geolocation") ? "이 앱은 위치를 사용해요" : "",
    policy.permissions.includes("camera") ? "이 앱은 카메라를 사용해요" : "",
  ].filter(Boolean);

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

    const notePreview = (issue: PreviewIssue | null) => {
      if (!issue) return;
      setPreviewNotes((prev) => {
        const next = [...prev.filter((item) => item.message !== issue.message), issue];
        return next.slice(-4);
      });
    };

    const ensureSamples = (collection: string) => {
      if (!samples.current[collection]) {
        const schema = findPreviewCollection(collectionsRef.current, collection);
        const rows = sampleFields(collection).map((data) => {
          if (!schema) return data;
          try {
            return previewRecordData(schema.fields, data, true).data;
          } catch {
            return {};
          }
        });
        samples.current[collection] = rows.map((data, index) => ({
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
        const parts = bridgeErrorParts(error);
        if (preview) notePreview({ level: "error", code: parts.code === "NOT_FOUND" ? "NOT_FOUND" : "VALIDATION", message: parts.message });
        postToApp({
          type: ALT_APP_RESPONSE,
          token,
          requestId: request.requestId,
          ok: false,
          message: parts.message,
          code: parts.code,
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
      if (method === "camera.capture") {
        const ok = await consentWait.current("camera");
        if (!ok) throw new Error("허용하지 않으면 사진을 남길 수 없어요.");
        if (preview || !formId) return { fileId: "preview", preview: true };
        return capturePhoto(formId);
      }
      if (method === "geo.current") {
        const ok = await consentWait.current("geolocation");
        if (!ok) throw new Error("허용하지 않으면 위치를 쓸 수 없어요.");
        if (preview) return { latitude: 37.5665, longitude: 126.978, preview: true };
        return readLocation();
      }
      if (method === "api.fetch") {
        if (preview || !runnerToken) {
          return { preview: true, provider: payload.provider, data: { note: "미리보기에서는 외부 자료를 가져오지 않아요." } };
        }
        return altAppClient.proxy(runnerToken, String(payload.provider || ""), (payload.params || {}) as Record<string, unknown>);
      }
      if (method === "notify") {
        if (preview || !runnerToken) return { sent: 1, preview: true };
        return altAppClient.notify(runnerToken, payload.target, String(payload.message || ""));
      }
      if (method === "remind") {
        if (preview || !runnerToken) return { ok: true, preview: true };
        return altAppClient.remind(runnerToken, payload);
      }
      if (method === "push.subscribe") {
        if (preview || !runnerToken) return { ok: false, preview: true };
        const key = await altAppClient.pushKey(runnerToken);
        if (!key?.enabled || !key.publicKey) throw new Error(key?.message || "이 서버는 아직 푸시 알림을 보내지 않아요.");
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(key.publicKey),
        });
        return altAppClient.pushSubscribe(runnerToken, subscription.toJSON());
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

    const requireCollection = (name: string) => {
      const schema = findPreviewCollection(collectionsRef.current, name);
      if (!schema) throw Object.assign(new Error(missingCollectionIssue(name).message), { code: "NOT_FOUND" });
      return schema;
    };

    const previewData = async (method: string, payload: Record<string, unknown>) => {
      const collection = String(payload.collection || "");
      if (!collection) throw Object.assign(new Error("기록 칸이 없습니다."), { code: "VALIDATION" });
      const schema = requireCollection(collection);
      if (method === "data.select") {
        return { records: ensureSamples(collection) };
      }
      if (method === "data.insert" || method === "data.update") {
        const written = previewRecordData(schema.fields, payload.data, method === "data.update");
        notePreview(droppedFieldIssue(written.dropped));
        if (method === "data.insert") {
          const record: SampleRecord = {
            _id: `sample-${Date.now()}`,
            collection,
            data: written.data,
            createdAt: new Date().toISOString(),
            createdByName: "미리보기",
          };
          ensureSamples(collection).unshift(record);
          return { record };
        }
        const records = ensureSamples(collection);
        const record = records.find((item) => item._id === String(payload.id || ""));
        if (!record) throw Object.assign(new Error("기록을 찾을 수 없습니다."), { code: "NOT_FOUND" });
        record.data = { ...record.data, ...written.data };
        return { record };
      }
      if (method === "data.delete") {
        const records = ensureSamples(collection);
        const record = records.find((item) => item._id === String(payload.id || ""));
        if (!record) throw Object.assign(new Error("기록을 찾을 수 없습니다."), { code: "NOT_FOUND" });
        samples.current[collection] = records.filter((item) => item._id !== record._id);
        return { record };
      }
      throw Object.assign(new Error("미리보기에서는 파일을 올리지 않습니다."), { code: "VALIDATION" });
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
  }, [appMeta?.boardName, appMeta?.roleLabel, appMeta?.title, formId, preview, publicToken, runnerToken, srcDoc, token, user?._id, user?.userId, user?.userName]);

  return (
    <div className={fill || preview ? style.frameFill : undefined}>
      {notices.length > 0 && !preview && !fill && <p className={style.permissionNote}>{notices.join(" · ")}</p>}
      {preview && previewNotes.length > 0 && (
        <div className={style.previewNotes} role="status">
          {previewNotes.map((item) => (
            <p key={item.message} className={item.level === "warning" ? style.previewWarn : style.previewError}>{item.message}</p>
          ))}
        </div>
      )}
      {ask && (
        <div className={style.consent}>
          <p>{ask.kind === "geolocation" ? "이 앱은 위치를 사용해요." : "이 앱은 카메라를 사용해요."}</p>
          <p>처음 한 번만 물어봅니다.</p>
          <div className={style.actions}>
            <button type="button" className={style.publish} onClick={() => ask.done(true)}>허용</button>
            <button type="button" className={style.choice} onClick={() => ask.done(false)}>거절</button>
          </div>
        </div>
      )}
    <iframe
      ref={frameRef}
      title={appMeta?.title || "앱"}
      sandbox={ALT_APP_IFRAME_SANDBOX}
      allow={allow || undefined}
      style={{
        width: "100%",
        height: fill || preview ? "100%" : bare ? "calc(100vh - 168px)" : undefined,
        minHeight: fill || preview ? 0 : bare ? "calc(100vh - 168px)" : 480,
        flex: fill || preview ? 1 : undefined,
        border: bare || preview ? 0 : "1px solid var(--border-color)",
        borderRadius: bare || preview ? 0 : 8,
        background: "#fff",
      }}
    />
    </div>
  );
};

export default AltAppFrame;
