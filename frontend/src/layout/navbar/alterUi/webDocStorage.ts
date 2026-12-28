/**
 * 웹 문서 막힌 창의 저장소 다리.
 *
 * 2026-12-18 시험 서버: 「성경 읽기 앱」 체크표 탭이 비어 있었다. 실행 창은 sandbox="allow-scripts"뿐이라
 * (같은 출처 없음) 문서 안에서 localStorage를 만지면 SecurityError가 나고, 그 줄에서 스크립트가 멈춰
 * 스크립트로 그리는 화면이 비었다. 모델이 만드는 앱은 거의 다 localStorage로 상태를 저장한다.
 *
 * 그래서 문서 맨 앞에 작은 스크립트를 끼운다(CSP 바로 뒤).
 * - 저장소를 못 쓰면 localStorage·sessionStorage를 메모리 저장소로 바꿔 끼운다. 스크립트가 멈추지 않는다.
 * - localStorage는 바뀔 때마다 내용 전체를 부모 창에 보낸다. 부모(WebDocFrame)는 그 창에서 온 것만 받아
 *   이 기기의 학교 화면 저장소에 계정과 문서 이름별로 둔다. 다음 실행 때 그 내용을 다시 넣어 준다.
 *   같은 이름의 고친 판도 같은 내용을 이어 쓴다.
 * 경계: 부모는 받은 것을 글자로 저장만 하고 실행하지 않는다. 문서 이름별 칸 하나, 크기 한도가 있다.
 * 문서는 여전히 학교 화면의 로그인·자료·다른 저장 칸에 닿지 않는다(sandbox·CSP 그대로).
 */
import { atDocStart } from "components/markdown/canvas/sandboxCsp";
import { accountLocal, storageAccount } from "utils/accountStorage";
import { accountsWithConversation } from "./activeConversation";

export const WEB_DOC_STORE_MESSAGE = "alter-webdoc-storage";
/** 문서 하나가 이 기기에 남길 수 있는 저장 내용(JSON 글자 수). 넘으면 이번 화면에서만 쓴다. */
export const WEB_DOC_STORE_MAX = 200_000;
const KEY_PREFIX = "alter.webDoc.store:";

export type TWebDocStore = Record<string, string>;

export const webDocStoreKey = (title: string) => `${KEY_PREFIX}${String(title || "").trim().slice(0, 120) || "웹 문서"}`;

/** 받은 값이 글자→글자 묶음이고 한도 안이면 그 묶음을, 아니면 null. */
export const storeFrom = (value: unknown): TWebDocStore | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: TWebDocStore = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v !== "string") return null;
    out[k] = v;
  }
  return JSON.stringify(out).length <= WEB_DOC_STORE_MAX ? out : null;
};

/** 막힌 창이 보낸 메시지에서 저장 내용을 꺼낸다. 다른 메시지면 null. */
export const storeFromMessage = (data: unknown): TWebDocStore | null => {
  if (!data || typeof data !== "object") return null;
  const msg = data as { type?: unknown; items?: unknown };
  return msg.type === WEB_DOC_STORE_MESSAGE ? storeFrom(msg.items) : null;
};

/**
 * 계정 없이 문서 이름만으로 두던 옛 저장 내용. 사람이 직접 적은 것이라 지우지 않는다.
 * 이 브라우저에서 Alter를 쓴 계정이 나 하나뿐일 때만 내 것으로 옮긴다. 아니면 누구 것인지 몰라 아무에게도 보이지 않는다.
 */
const adoptOwnerless = (key: string): string | null => {
  const users = accountsWithConversation();
  if (users.length !== 1 || users[0] !== storageAccount()) return null;
  const raw = window.localStorage.getItem(key);
  if (raw && accountLocal.setItem(key, raw)) window.localStorage.removeItem(key);
  return raw;
};

export const readWebDocStore = (key: string): TWebDocStore => {
  try {
    const raw = accountLocal.getItem(key) ?? adoptOwnerless(key);
    return (raw && storeFrom(JSON.parse(raw))) || {};
  } catch {
    return {};
  }
};

export const saveWebDocStore = (key: string, items: TWebDocStore) => {
  // 이 기기 저장소가 가득 차면 이번 실행 동안만 쓴다
  if (Object.keys(items).length) accountLocal.setItem(key, JSON.stringify(items));
  else accountLocal.removeItem(key);
};

/** 스크립트 안에 넣을 JSON. </script>·줄 구분 문자가 스크립트를 끊지 않게 바꾼다. */
const scriptJson = (value: unknown) =>
  JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

const shimScript = (seed: TWebDocStore) => `<script>(function(){
try{window.localStorage.getItem("x");return;}catch(e){}
function make(seed,persist){
var data=Object.create(null);for(var k in seed){if(typeof seed[k]==="string")data[k]=seed[k];}
function save(){if(!persist)return;try{var o={};for(var k in data)o[k]=data[k];parent.postMessage({type:${JSON.stringify(WEB_DOC_STORE_MESSAGE)},items:o},"*");}catch(e){}}
var api={getItem:function(k){k=String(k);return k in data?data[k]:null;},
setItem:function(k,v){data[String(k)]=String(v);save();},
removeItem:function(k){delete data[String(k)];save();},
clear:function(){for(var k in data)delete data[k];save();},
key:function(i){var ks=Object.keys(data);return i>=0&&i<ks.length?ks[i]:null;}};
return new Proxy(api,{
get:function(t,p){if(p==="length")return Object.keys(data).length;if(p in api)return api[p];return typeof p==="string"&&p in data?data[p]:undefined;},
set:function(t,p,v){if(!(p in api)){data[String(p)]=String(v);save();}return true;},
deleteProperty:function(t,p){delete data[String(p)];save();return true;},
has:function(t,p){return p in api||p in data;},
ownKeys:function(){return Object.keys(data);},
getOwnPropertyDescriptor:function(t,p){return p in data?{value:data[p],enumerable:true,configurable:true,writable:true}:undefined;}});
}
var local=make(${scriptJson(seed)},true),session=make({},false);
try{Object.defineProperty(window,"localStorage",{configurable:true,get:function(){return local;}});}catch(e){}
try{Object.defineProperty(window,"sessionStorage",{configurable:true,get:function(){return session;}});}catch(e){}
})();</script>`;

/** 문서 맨 앞에 저장소 다리를 끼운다. CSP는 그 뒤에 끼워 맨 앞에 둔다(lockDownHtml). */
export const withStorageBridge = (html: string, seed: TWebDocStore) => atDocStart(html, shimScript(seed));
