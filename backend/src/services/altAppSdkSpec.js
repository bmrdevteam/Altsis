/**
 * window.altsis 표면의 단일 원본.
 * 프롬프트, 규칙서, 타입, 검사기의 허용 목록이 여기서 갈라진다.
 */
import { SDK_VERSION } from "./altAppPolicy.js";

export { SDK_VERSION };

/** iframe 브리지 postMessage 메서드. 게스트의 from/on 은 이 목록으로 번역된다. */
export const BRIDGE_METHODS = [
  "auth.getUser",
  "context",
  "members",
  "ai.ask",
  "data.select",
  "data.insert",
  "data.update",
  "data.delete",
  "storage.upload",
  "storage.getUrl",
  "storage.delete",
  "camera.capture",
  "geo.current",
  "api.fetch",
  "notify",
  "remind",
  "push.subscribe",
];

/**
 * 점 표기 허용 트리. 값이 빈 배열이면 그 이름 자체가 함수다.
 * from() 이 돌려주는 메서드는 FROM_METHODS.
 */
export const SDK_TREE = {
  auth: ["getUser"],
  context: [],
  members: [],
  from: [],
  notify: [],
  remind: [],
  ai: ["ask"],
  storage: ["upload", "getUrl", "delete"],
  data: ["select", "insert", "update", "delete", "subscribe"],
  camera: ["capture"],
  geo: ["current"],
  api: ["fetch"],
  push: ["subscribe"],
};

export const FROM_METHODS = ["select", "insert", "update", "delete", "on"];

export const SDK_CALLS = [
  {
    id: "auth.getUser",
    bridge: "auth.getUser",
    group: "base",
    signature: "altsis.auth.getUser()",
    returnsKo: "로그인한 사용자 `{ _id, userId?, userName? }`. 공개 링크는 `{ role: \"anonymous\" }`.",
    returnsEn: "Signed-in user `{ _id, userId?, userName? }`. A public link returns `{ role: \"anonymous\" }`.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "로그인·로그아웃은 만들지 않습니다.",
    notesEn: "Do not build login or logout.",
  },
  {
    id: "context",
    bridge: "context",
    group: "base",
    signature: "altsis.context()",
    returnsKo: "`{ user: { name, role }, app: { title }, board: { name } }`. role은 한글 라벨(선생님/학생)이고 id·이메일은 없습니다.",
    returnsEn: "`{ user: { name, role }, app: { title }, board: { name } }`. role is a Korean label. No id and no email.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "members",
    bridge: "members",
    group: "members",
    signature: "altsis.members()",
    returnsKo: "`{ members: [{ name, role }] }`. id·이메일은 없습니다.",
    returnsEn: "`{ members: [{ name, role }] }`. No id and no email.",
    requiresKo: "META capabilities에 \"members\".",
    requiresEn: "META capabilities includes \"members\".",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "ai.ask",
    bridge: "ai.ask",
    group: "ai",
    signature: "altsis.ai.ask(prompt)",
    returnsKo: "`{ text }`. 본인 기록만 보고, 호출자의 Alt 한도를 씁니다.",
    returnsEn: "`{ text }`. Only the caller's own records. Spends the caller's Alt quota.",
    requiresKo: "META capabilities에 \"ai\".",
    requiresEn: "META capabilities includes \"ai\".",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "from.select",
    bridge: "data.select",
    group: "data",
    signature: "altsis.from(name).select(query?)",
    returnsKo: "`{ records }`. 한 번에 최대 100건.",
    returnsEn: "`{ records }`. At most 100 rows.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "from.insert",
    bridge: "data.insert",
    group: "data",
    signature: "altsis.from(name).insert(data)",
    returnsKo: "`{ record }`. 선언한 필드만 저장됩니다.",
    returnsEn: "`{ record }`. Only declared fields are stored.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "from.update",
    bridge: "data.update",
    group: "data",
    signature: "altsis.from(name).update(id, data)",
    returnsKo: "`{ record }`.",
    returnsEn: "`{ record }`.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "from.delete",
    bridge: "data.delete",
    group: "data",
    signature: "altsis.from(name).delete(id)",
    returnsKo: "`{ record }`.",
    returnsEn: "`{ record }`.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "from.on",
    bridge: "",
    group: "data",
    signature: "altsis.from(name).on(\"insert\"|\"update\"|\"delete\", handler)",
    returnsKo: "구독을 끄는 함수.",
    returnsEn: "An unsubscribe function.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "브라우저 저장소가 아니라 이 앱의 기록 변경입니다.",
    notesEn: "Record changes for this app, not browser storage.",
  },
  {
    id: "data.select",
    bridge: "data.select",
    group: "data",
    signature: "altsis.data.select(name, query?)",
    returnsKo: "from(name).select 과 같습니다.",
    returnsEn: "Same as from(name).select.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "data.insert",
    bridge: "data.insert",
    group: "data",
    signature: "altsis.data.insert(name, data)",
    returnsKo: "from(name).insert 과 같습니다.",
    returnsEn: "Same as from(name).insert.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "data.update",
    bridge: "data.update",
    group: "data",
    signature: "altsis.data.update(name, id, data)",
    returnsKo: "from(name).update 과 같습니다.",
    returnsEn: "Same as from(name).update.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "data.delete",
    bridge: "data.delete",
    group: "data",
    signature: "altsis.data.delete(name, id)",
    returnsKo: "from(name).delete 과 같습니다.",
    returnsEn: "Same as from(name).delete.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "data.subscribe",
    bridge: "",
    group: "data",
    signature: "altsis.data.subscribe(name, event, handler)",
    returnsKo: "from(name).on 과 같습니다.",
    returnsEn: "Same as from(name).on.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "storage.upload",
    bridge: "storage.upload",
    group: "files",
    signature: "altsis.storage.upload(file)",
    returnsKo: "`{ assetId }`.",
    returnsEn: "`{ assetId }`.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "파일은 8MB 이하입니다.",
    notesEn: "Files are at most 8MB.",
  },
  {
    id: "storage.getUrl",
    bridge: "storage.getUrl",
    group: "files",
    signature: "altsis.storage.getUrl(fileId)",
    returnsKo: "`{ url, expiresAt? }`. 이미지는 이 주소로만 보여 줍니다.",
    returnsEn: "`{ url, expiresAt? }`. Show images only with this URL.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "storage.delete",
    bridge: "storage.delete",
    group: "files",
    signature: "altsis.storage.delete(fileId)",
    returnsKo: "`{ ok }`.",
    returnsEn: "`{ ok }`.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "camera.capture",
    bridge: "camera.capture",
    group: "camera",
    signature: "altsis.camera.capture()",
    returnsKo: "`{ fileId }`.",
    returnsEn: "`{ fileId }`.",
    requiresKo: "`data-permissions=\"camera\"` 와 사용자 동의.",
    requiresEn: "`data-permissions=\"camera\"` and the user's consent.",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "geo.current",
    bridge: "geo.current",
    group: "geo",
    signature: "altsis.geo.current()",
    returnsKo: "`{ latitude, longitude }`. 한 번만 읽고 계속 추적하지 않습니다.",
    returnsEn: "`{ latitude, longitude }`. One reading, not a watch.",
    requiresKo: "`data-permissions=\"geolocation\"` 와 사용자 동의.",
    requiresEn: "`data-permissions=\"geolocation\"` and the user's consent.",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "api.fetch",
    bridge: "api.fetch",
    group: "api",
    signature: "altsis.api.fetch(\"weather\"|\"air\"|\"holidays\", params?)",
    returnsKo: "서버가 대신 가져온 자료. 사용자 정보는 넘기지 않습니다.",
    returnsEn: "Data fetched by the server. User identity is not forwarded.",
    requiresKo: "`data-providers`에 그 이름을 적습니다.",
    requiresEn: "List the provider on `data-providers`.",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "notify",
    bridge: "notify",
    group: "notify",
    signature: "altsis.notify(userIds | \"me\" | \"board-members\", message)",
    returnsKo: "알림을 보냅니다. \"board-members\"는 선생님만.",
    returnsEn: "Sends a notice. \"board-members\" is teacher-only.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "remind",
    bridge: "remind",
    group: "notify",
    signature: "altsis.remind({ title, at, repeat: \"once\"|\"daily\" })",
    returnsKo: "예약 알림.",
    returnsEn: "A scheduled reminder.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
  {
    id: "push.subscribe",
    bridge: "push.subscribe",
    group: "notify",
    signature: "altsis.push.subscribe()",
    returnsKo: "이 기기의 푸시 구독.",
    returnsEn: "Push subscription for this device.",
    requiresKo: "",
    requiresEn: "",
    notesKo: "",
    notesEn: "",
  },
];

const GROUP_PATTERNS = [
  ["members", /멤버|명단|학생\s*목록|members/i],
  ["ai", /물어|요약|정리해|인공지능|\bAI\b/i],
  ["camera", /사진|카메라|촬영|camera/i],
  ["geo", /위치|지도|geolocation/i],
  ["api", /날씨|대기|미세먼지|공휴일|weather|holiday/i],
  ["notify", /알림|알려|푸시|리마인드|remind|notify/i],
];

const ALWAYS_GROUPS = new Set(["base", "data", "files"]);

export function bridgeMethods() {
  return BRIDGE_METHODS.slice();
}

export function sdkGroupsForMessage(message) {
  const text = String(message || "");
  const groups = new Set(ALWAYS_GROUPS);
  for (const [group, pattern] of GROUP_PATTERNS) {
    if (pattern.test(text)) groups.add(group);
  }
  return groups;
}

function callLine(call, language) {
  const returns = language === "ko" ? call.returnsKo : call.returnsEn;
  const requires = language === "ko" ? call.requiresKo : call.requiresEn;
  const notes = language === "ko" ? call.notesKo : call.notesEn;
  const extra = [requires, notes].filter(Boolean).join(" ");
  return `- \`${call.signature}\` → ${returns}${extra ? ` ${extra}` : ""}`;
}

export function renderSdkLines(language, groups) {
  const allowed = groups || null;
  return SDK_CALLS
    .filter((call) => !allowed || allowed.has(call.group))
    .map((call) => callLine(call, language));
}

export function renderSdkPrompt(message) {
  const groups = sdkGroupsForMessage(message);
  const lines = renderSdkLines("en", groups);
  const folded = GROUP_PATTERNS
    .map(([group]) => group)
    .filter((group) => !groups.has(group));
  if (folded.length) {
    const names = SDK_CALLS
      .filter((call) => folded.includes(call.group))
      .map((call) => call.signature)
      .join(", ");
    lines.push(`- Also available when the teacher asks: ${names}.`);
  }
  return lines.join("\n");
}

export function publicSdkSpec() {
  return SDK_CALLS.map((call) => ({
    name: call.id,
    signature: call.signature,
    returns: call.returnsKo,
    requires: call.requiresKo || null,
    notes: call.notesKo || null,
    bridge: call.bridge || null,
  }));
}

export function renderAltsisDts() {
  return `/* Generated by backend/scripts/buildAltAppDocs.js from altAppSdkSpec.js. Do not edit by hand. */
export type AltsisRecord = {
  _id: string;
  collection: string;
  owner: string | null;
  data: Record<string, unknown>;
  createdByName?: string;
  createdAt?: string;
};

export type AltsisQuery = {
  filters?: { field: string; op: "eq" | "ne" | "gt" | "gte" | "lt" | "lte" | "contains"; value: unknown }[];
  limit?: number;
  skip?: number;
  sort?: string;
  descending?: boolean;
};

export type AltsisEvent = "insert" | "update" | "delete";

export interface AltsisCollection {
  select(query?: AltsisQuery): Promise<{ records: AltsisRecord[] }>;
  insert(data: Record<string, unknown>): Promise<{ record: AltsisRecord }>;
  update(id: string, data: Record<string, unknown>): Promise<{ record: AltsisRecord }>;
  delete(id: string): Promise<{ record: AltsisRecord }>;
  on(event: AltsisEvent, handler: (record: AltsisRecord) => void): () => void;
}

export interface AltsisSdk {
  auth: {
    getUser(): Promise<{ _id?: string; userId?: string; userName?: string; role?: string }>;
  };
  context(): Promise<{
    user: { name: string; role: string };
    app: { title: string };
    board: { name: string };
  }>;
  members(): Promise<{ members: { name: string; role: string }[] }>;
  ai: { ask(prompt: string): Promise<{ text: string }> };
  from(collection: string): AltsisCollection;
  data: {
    select(collection: string, query?: AltsisQuery): Promise<{ records: AltsisRecord[] }>;
    insert(collection: string, data: Record<string, unknown>): Promise<{ record: AltsisRecord }>;
    update(collection: string, id: string, data: Record<string, unknown>): Promise<{ record: AltsisRecord }>;
    delete(collection: string, id: string): Promise<{ record: AltsisRecord }>;
    subscribe(collection: string, event: AltsisEvent, handler: (record: AltsisRecord) => void): () => void;
  };
  storage: {
    upload(file: File, meta?: { purpose?: "asset" | "upload"; recordId?: string; fieldKey?: string }): Promise<{ assetId: string }>;
    getUrl(fileId: string): Promise<{ url: string; expiresAt?: string }>;
    delete(fileId: string): Promise<{ ok: boolean }>;
  };
  camera: { capture(): Promise<{ fileId: string }> };
  geo: { current(): Promise<{ latitude: number; longitude: number }> };
  api: { fetch(provider: "weather" | "air" | "holidays", params?: Record<string, unknown>): Promise<unknown> };
  notify(target: string | string[], message: string): Promise<unknown>;
  remind(input: { title: string; at: string; repeat?: "once" | "daily" }): Promise<unknown>;
  push: { subscribe(): Promise<unknown> };
}

declare global {
  interface Window {
    altsis: AltsisSdk;
  }
}

export {};
`;
}
