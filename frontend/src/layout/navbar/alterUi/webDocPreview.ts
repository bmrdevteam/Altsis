/**
 * 웹 문서 카드의 미리보기(시안 H1·H2).
 *
 * 2026-12-19 시험 서버: 카드에 설명 줄만 네 줄이고, 누르기 전에는 앱이 어떻게 생겼는지 보이지 않았다.
 * 그래서 카드를 처음 볼 때 한 번, 실행과 같은 막힌 창(WEB_DOC_SANDBOX·CSP·저장소 다리 그대로)에서 앱을 잠깐 돌리고,
 * 그 순간 모습을 HTML로 떠서(스크립트는 빼고 캔버스는 그림으로) 둔다. 보일 때는 아무 권한도 없는 창
 * (sandbox="")에 그 HTML을 그림처럼 그린다. 스크립트가 돌지 않으니 미리보기는 눌러도 움직이지 않는다.
 *
 * 경계:
 * - 뜨는 창도 실행 창과 같은 막힌 창이다. 학교 화면의 로그인·자료·저장소에 닿지 않고 밖으로 보내지 못한다.
 * - 뜬 모습은 판(코드)마다 이 기기에 한 번만 저장하고, 가장 최근 PREVIEW_KEEP개만 남긴다.
 * - 한 번에 한 카드만 뜬다(takePreviewTurn). 화면에 보이는 카드만 뜬다(WebDocPreview).
 */
import { atDocStart } from "components/markdown/canvas/sandboxCsp";
import { lockDownHtml } from "./webDoc";

export const WEB_DOC_PREVIEW_MESSAGE = "alter-webdoc-preview";
/** 앱이 다 그린 뒤 이만큼 기다렸다가 뜬다(처음 그리는 애니메이션이 끝나게). */
export const PREVIEW_DELAY_MS = 900;
/** 이 안에 모습이 오지 않으면 미리보기 없이 둔다. */
export const PREVIEW_TIMEOUT_MS = 5000;
/** 뜨는 창의 크기. 보일 때는 카드 폭에 맞춰 줄인다. */
export const PREVIEW_WIDTH = 480;
export const PREVIEW_HEIGHT = 320;
/** 뜬 모습 하나의 한도(글자 수). 캔버스 그림이 커서 넘으면 미리보기 없이 둔다. */
export const PREVIEW_MAX_CHARS = 400_000;
export const PREVIEW_KEEP = 12;
const KEY_PREFIX = "alter.webDoc.preview:";
const INDEX_KEY = "alter.webDoc.previews";

/** 문서 안에서 돌아 모습을 뜨는 스크립트. 문서의 스크립트가 다 돈 뒤(load + 잠깐)에 한 번만 보낸다. */
const captureScript = () => `<script>(function(){
var sent=false;
function snap(){if(sent)return;sent=true;var html="";try{
var root=document.documentElement.cloneNode(true);
var live=document.querySelectorAll("canvas"),copies=root.querySelectorAll("canvas");
for(var i=0;i<copies.length&&i<live.length;i++){try{var img=document.createElement("img");img.src=live[i].toDataURL("image/png");
img.setAttribute("style",live[i].getAttribute("style")||"");img.className=live[i].className;
img.width=live[i].clientWidth||live[i].width;img.height=live[i].clientHeight||live[i].height;copies[i].parentNode.replaceChild(img,copies[i]);}catch(e){}}
var fl=document.querySelectorAll("input,textarea,select"),fc=root.querySelectorAll("input,textarea,select");
for(var j=0;j<fc.length&&j<fl.length;j++){var f=fl[j],c=fc[j];
if(f.type==="checkbox"||f.type==="radio"){if(f.checked)c.setAttribute("checked","");else c.removeAttribute("checked");}
else if(f.tagName==="TEXTAREA"){c.textContent=f.value;}else if(f.tagName!=="SELECT"){c.setAttribute("value",f.value);}}
var ss=root.querySelectorAll("script");for(var k=0;k<ss.length;k++)ss[k].parentNode.removeChild(ss[k]);
html="<!doctype html>"+root.outerHTML;}catch(e){html="";}
try{parent.postMessage({type:${JSON.stringify(WEB_DOC_PREVIEW_MESSAGE)},html:html},"*");}catch(e){}}
function later(){setTimeout(snap,${PREVIEW_DELAY_MS});}
if(document.readyState==="complete")later();else addEventListener("load",later);
})();</script>`;

/** 실행할 문서(저장소 다리를 끼운 것)에 모습 뜨는 스크립트를 더한다. CSP는 그 뒤 lockDownHtml로 맨 앞에 둔다. */
export const withPreviewCapture = (html: string) => lockDownHtml(atDocStart(html, captureScript()));

/** 뜨는 창이 보낸 메시지에서 모습을 꺼낸다. 이 메시지가 아니면 undefined, 뜨기에 실패했으면 "". */
export const previewFromMessage = (data: unknown): string | undefined => {
  if (!data || typeof data !== "object") return undefined;
  const msg = data as { type?: unknown; html?: unknown };
  if (msg.type !== WEB_DOC_PREVIEW_MESSAGE) return undefined;
  const html = typeof msg.html === "string" ? msg.html : "";
  return html.length <= PREVIEW_MAX_CHARS ? html : "";
};

/** 보일 때의 문서: 막는 규칙(CSP)을 다시 달고, 스크롤 막대를 감춘다. 이 창에는 스크립트 권한이 없다. */
export const previewSrcDoc = (shot: string) =>
  lockDownHtml(atDocStart(shot, "<style>html,body{overflow:hidden!important}</style>"));

const readIndex = (): string[] => {
  try {
    const list = JSON.parse(window.localStorage.getItem(INDEX_KEY) || "[]");
    return Array.isArray(list) ? list.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
};

export const readPreview = (id: string): string | null => {
  try {
    return window.localStorage.getItem(KEY_PREFIX + id);
  } catch {
    return null;
  }
};

/** 뜬 모습을 이 기기에 둔다. 가장 오래된 것부터 지워 PREVIEW_KEEP개만 남긴다. 저장소가 차면 이번 화면에서만 쓴다. */
export const savePreview = (id: string, shot: string) => {
  try {
    const keep = [...readIndex().filter((item) => item !== id), id];
    while (keep.length > PREVIEW_KEEP) window.localStorage.removeItem(KEY_PREFIX + keep.shift());
    window.localStorage.setItem(KEY_PREFIX + id, shot);
    window.localStorage.setItem(INDEX_KEY, JSON.stringify(keep));
  } catch {
    /* 저장소가 가득 차면 이번 화면에서만 쓴다 */
  }
};

/* 한 번에 한 카드만 뜬다: 대화에 앱이 여럿이어도 차례로. */
type TTurn = (done: () => void) => void;
const waiting: TTurn[] = [];
let busy = false;

const pump = () => {
  if (busy) return;
  const next = waiting.shift();
  if (!next) return;
  busy = true;
  let finished = false;
  next(() => {
    if (finished) return;
    finished = true;
    busy = false;
    pump();
  });
};

/** 뜰 차례를 기다린다. 차례가 오면 start(done)을 부르고, 끝나면 done을 불러야 다음 카드가 뜬다. 돌려준 함수는 기다림을 거둔다. */
export const takePreviewTurn = (start: TTurn) => {
  waiting.push(start);
  pump();
  return () => {
    const at = waiting.indexOf(start);
    if (at >= 0) waiting.splice(at, 1);
  };
};

/** 테스트용: 차례 상태를 처음으로. */
export const resetPreviewTurnsForTest = () => {
  waiting.length = 0;
  busy = false;
};
