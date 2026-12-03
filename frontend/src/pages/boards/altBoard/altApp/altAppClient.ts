import axios from "axios";
import { createAltAppToken } from "./altAppBridge";

const root = () => `${process.env.REACT_APP_SERVER_URL}/api/alt-apps`;

function publicVisitorKey(token: string): string {
  const storageKey = `altsis-app-visitor:${token}`;
  try {
    const existing = localStorage.getItem(storageKey);
    if (existing && /^[a-f0-9]{32}$/i.test(existing)) {
      return existing.toLowerCase();
    }
    const next = createAltAppToken();
    localStorage.setItem(storageKey, next);
    return next;
  } catch {
    return createAltAppToken();
  }
}

function publicHeaders(token: string): Record<string, string> {
  return { "X-Alt-App-Visitor": publicVisitorKey(token) };
}

async function request(config: {
  method: string;
  url: string;
  data?: unknown;
  params?: unknown;
  headers?: Record<string, string>;
  withCredentials?: boolean;
  signal?: AbortSignal;
}) {
  const response = await axios({
    ...config,
    withCredentials: config.withCredentials !== false,
  });
  return response.data;
}

export const altAppClient = {
  rules: () => request({ method: "get", url: `${root()}/rules` }),
  check: (
    html: string,
    collections?: { name: string; fields?: { key: string; type?: string; required?: boolean }[] }[],
    signal?: AbortSignal
  ) => request({ method: "post", url: `${root()}/check`, data: { html, collections }, signal }),
  create: (data: Record<string, unknown>) =>
    request({ method: "post", url: root(), data }),
  detail: (formId: string) => request({ method: "get", url: `${root()}/${formId}` }),
  update: (formId: string, data: Record<string, unknown>) =>
    request({ method: "put", url: `${root()}/${formId}`, data }),
  applyTemplate: (formId: string, template: string) =>
    request({ method: "post", url: `${root()}/${formId}/template`, data: { template } }),
  saveCollection: (formId: string, data: Record<string, unknown>) =>
    request({ method: "post", url: `${root()}/${formId}/collections`, data }),
  deleteCollection: (formId: string, name: string) =>
    request({ method: "delete", url: `${root()}/${formId}/collections/${name}` }),
  records: (formId: string, params: Record<string, unknown>) =>
    request({ method: "get", url: `${root()}/${formId}/records`, params }),
  createRecord: (formId: string, data: Record<string, unknown>) =>
    request({ method: "post", url: `${root()}/${formId}/records`, data }),
  updateRecord: (formId: string, recordId: string, data: Record<string, unknown>) =>
    request({ method: "patch", url: `${root()}/${formId}/records/${recordId}`, data }),
  deleteRecord: (formId: string, recordId: string) =>
    request({ method: "delete", url: `${root()}/${formId}/records/${recordId}` }),
  assets: (formId: string) => request({ method: "get", url: `${root()}/${formId}/assets` }),
  upload: (formId: string, file: File, purpose: string) => {
    const data = new FormData();
    data.append("file", file);
    data.append("purpose", purpose);
    return request({ method: "post", url: `${root()}/${formId}/assets`, data });
  },
  assetUrl: (formId: string, assetId: string) =>
    request({ method: "get", url: `${root()}/${formId}/assets/${assetId}/url` }),
  deleteAsset: (formId: string, assetId: string) =>
    request({ method: "delete", url: `${root()}/${formId}/assets/${assetId}` }),
  createPublicLink: (formId: string, data: Record<string, unknown>) =>
    request({ method: "post", url: `${root()}/${formId}/public-links`, data }),
  revokePublicLink: (formId: string, linkId: string) =>
    request({ method: "delete", url: `${root()}/${formId}/public-links/${linkId}` }),
  exportPackage: (formId: string) =>
    request({ method: "get", url: `${root()}/${formId}/export` }),
  importPackage: (formId: string, data: Record<string, unknown>) =>
    request({ method: "post", url: `${root()}/${formId}/import`, data }),
  importZip: (formId: string, zipBase64: string) =>
    request({ method: "post", url: `${root()}/${formId}/import-zip`, data: { zipBase64 } }),
  studio: (formId: string, data: { message: string; mode: "draft" | "edit"; model?: string }, signal?: AbortSignal) =>
    request({ method: "post", url: `${root()}/${formId}/studio`, data, signal }),
  plan: (formId: string, data: { message: string; model?: string; understanding?: unknown }, signal?: AbortSignal) =>
    request({ method: "post", url: `${root()}/${formId}/plan`, data, signal }),
  saveUnderstanding: (formId: string, data: { understanding: unknown }) =>
    request({ method: "post", url: `${root()}/${formId}/plan/understanding`, data }),
  confirmPlan: (formId: string, data: { plan: unknown; rebuild?: boolean; model?: string }, signal?: AbortSignal) =>
    request({ method: "post", url: `${root()}/${formId}/plan/confirm`, data, signal }),
  derivePlan: (formId: string, signal?: AbortSignal) =>
    request({ method: "post", url: `${root()}/${formId}/plan/derive`, signal }),
  restoreDraft: (formId: string, revision: number) =>
    request({ method: "post", url: `${root()}/${formId}/draft-revisions/${revision}/restore` }),
  publish: (formId: string) =>
    request({ method: "post", url: `${root()}/${formId}/publish` }),
  versions: (formId: string) =>
    request({ method: "get", url: `${root()}/${formId}/versions` }),
  restoreVersion: (formId: string, revision: number) =>
    request({ method: "post", url: `${root()}/${formId}/versions/${revision}/restore` }),
  submissions: (formId: string) =>
    request({ method: "get", url: `${root()}/${formId}/submissions` }),
  members: (formId: string) =>
    request({ method: "get", url: `${root()}/${formId}/members` }),
  ask: (formId: string, prompt: string) =>
    request({ method: "post", url: `${root()}/${formId}/ask`, data: { prompt } }),
  mine: () => request({ method: "get", url: `${root()}/mine` }),
  run: (token: string) => request({ method: "get", url: `${root()}/run/${encodeURIComponent(token)}` }),
  proxy: (token: string, provider: string, params: Record<string, unknown>) =>
    request({ method: "post", url: `${root()}/run/${encodeURIComponent(token)}/proxy/${encodeURIComponent(provider)}`, data: params }),
  notify: (token: string, target: unknown, message: string) =>
    request({ method: "post", url: `${root()}/run/${encodeURIComponent(token)}/notify`, data: { target, message } }),
  remind: (token: string, data: Record<string, unknown>) =>
    request({ method: "post", url: `${root()}/run/${encodeURIComponent(token)}/remind`, data }),
  pushKey: (token: string) =>
    request({ method: "get", url: `${root()}/run/${encodeURIComponent(token)}/push-key` }),
  pushSubscribe: (token: string, subscription: PushSubscriptionJSON) =>
    request({ method: "post", url: `${root()}/run/${encodeURIComponent(token)}/push`, data: subscription }),
  short: (code: string) => request({ method: "get", url: `${root()}/short/${encodeURIComponent(code)}` }),
  publicDetail: (token: string) =>
    request({
      method: "get",
      url: `${root()}/public/${encodeURIComponent(token)}`,
      withCredentials: false,
    }),
  publicRecords: (token: string, params: Record<string, unknown>) =>
    request({
      method: "get",
      url: `${root()}/public/${encodeURIComponent(token)}/records`,
      params,
      headers: publicHeaders(token),
      withCredentials: false,
    }),
  publicCreate: (token: string, data: Record<string, unknown>) =>
    request({
      method: "post",
      url: `${root()}/public/${encodeURIComponent(token)}/records`,
      data,
      headers: publicHeaders(token),
      withCredentials: false,
    }),
  publicUpload: async (token: string, file: { name: string; type: string; buffer: ArrayBuffer }) => {
    const data = new FormData();
    data.append("file", new Blob([file.buffer], { type: file.type }), file.name);
    data.append("purpose", "upload");
    return request({
      method: "post",
      url: `${root()}/public/${encodeURIComponent(token)}/assets`,
      data,
      headers: publicHeaders(token),
      withCredentials: false,
    });
  },
  publicAssetUrl: (token: string, assetId: string) =>
    request({
      method: "get",
      url: `${root()}/public/${encodeURIComponent(token)}/assets/${assetId}/url`,
      headers: publicHeaders(token),
      withCredentials: false,
    }),
};
