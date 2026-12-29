/**
 * 캔버스 미리보기 iframe에 끼우는 보고 스크립트(오류·console 출력·바깥 통신·스크롤 위치를 부모 창에 알린다).
 * 쓰임과 메시지 꼴은 canvasModel.ts의 injectCanvasErrorReporter·parseCanvasReport를 본다.
 * 사용자 스크립트의 줄 번호가 밀리지 않도록 줄바꿈 없이 한 줄이어야 한다.
 */
import i18n from "i18n";

/** 스크립트 안에 끼울 글자 값. 따옴표·줄바꿈·닫는 태그가 스크립트를 깨지 않게 한다. */
const scriptLiteral = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/** iframe 안에서는 사전을 못 쓰므로, 끼울 때 화면 언어의 글을 스크립트에 넣는다(콘솔에만 보이는 글). */
export const canvasErrorReporterScript = (maxReports: number, messageType: string) => {
  const text = scriptLiteral({
    many: i18n.t("editor:canvas.frame.tooMany"),
    anon: i18n.t("editor:canvas.frame.anonymous"),
    err: i18n.t("editor:canvas.frame.scriptError"),
    rej: i18n.t("editor:canvas.frame.unhandled", { message: "%s" }),
  });
  const type = scriptLiteral(messageType);
  const img = i18n.t("editor:canvas.frame.res.img");
  const resources = scriptLiteral({
    script: i18n.t("editor:canvas.frame.res.script"),
    link: i18n.t("editor:canvas.frame.res.link"),
    css: i18n.t("editor:canvas.frame.res.css"),
    img,
    image: img,
    video: i18n.t("editor:canvas.frame.res.video"),
    audio: i18n.t("editor:canvas.frame.res.audio"),
    iframe: "iframe",
    other: i18n.t("editor:canvas.frame.res.other"),
  });
  return `<script>(function(){var n=0,M=${maxReports},T=${text};var P=function(d){n++;if(n>M+1)return;if(n===M+1)d={kind:"console",level:"warn",message:T.many};d.type=${type};try{parent.postMessage(d,"*")}catch(_){}};var f=function(v){if(typeof v==="string")return v;if(v instanceof Error)return v.name+": "+v.message;if(typeof v==="function")return "ƒ "+(v.name||T.anon)+"()";if(typeof v==="undefined")return "undefined";try{var j=JSON.stringify(v);if(j!==undefined)return j}catch(_){}return String(v)};["log","info","warn","error","debug"].forEach(function(l){var o=console[l];console[l]=function(){var a=[];for(var i=0;i<arguments.length;i++)a.push(f(arguments[i]));P({kind:"console",level:l,message:a.join(" ")});if(o)return o.apply(console,arguments)}});window.addEventListener("error",function(e){P({kind:"error",level:"error",message:String(e.message||T.err),line:e.lineno||0})});window.addEventListener("unhandledrejection",function(e){var r=e.reason;P({kind:"error",level:"error",message:T.rej.replace("%s",function(){return r&&r.message?r.message:f(r)})})});(function(){var seen={},L=${resources};var N=function(how,u){var a;try{a=new URL(String(u),document.baseURI)}catch(_){return}if(!/^(https?|wss?):$/.test(a.protocol))return;var k=how+" "+a.href;if(seen[k])return;seen[k]=1;P({kind:"network",level:"network",message:how+" "+a.href})};if(window.fetch){var of=window.fetch;window.fetch=function(i,o){try{N("fetch "+String((o&&o.method)||(i&&i.method)||"GET").toUpperCase(),i&&i.url?i.url:i)}catch(_){}return of.apply(this,arguments)}}if(window.XMLHttpRequest){var xo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){try{N("XHR "+String(m).toUpperCase(),u)}catch(_){}return xo.apply(this,arguments)}}var wrap=function(name,label){var C=window[name];if(!C)return;var X=function(u,p){try{N(label,u)}catch(_){}return arguments.length>1?new C(u,p):new C(u)};X.prototype=C.prototype;for(var key in C)try{X[key]=C[key]}catch(_){}["CONNECTING","OPEN","CLOSING","CLOSED"].forEach(function(c){if(c in C)X[c]=C[c]});window[name]=X};wrap("WebSocket","WebSocket");wrap("EventSource","EventSource");if(navigator.sendBeacon){var sb=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=function(u,d){try{N("sendBeacon",u)}catch(_){}return sb(u,d)}}try{new PerformanceObserver(function(l){l.getEntries().forEach(function(e){var t=e.initiatorType;if(t==="fetch"||t==="xmlhttprequest"||t==="beacon")return;N(L[t]||t,e.name)})}).observe({type:"resource",buffered:true})}catch(_){}})();var S=function(d){d.type=${type};try{parent.postMessage(d,"*")}catch(_){}};var q=0,W=function(){S({kind:"scroll",x:window.scrollX,y:window.scrollY})};window.addEventListener("scroll",function(){if(q)return;q=1;setTimeout(function(){q=0;W()},80)});window.addEventListener("pagehide",W);window.addEventListener("message",function(e){var d=e.data;if(e.source!==parent||!d||d.type!==${type}||d.kind!=="restore")return;var x=Number(d.x)||0,y=Number(d.y)||0;window.scrollTo(x,y);setTimeout(function(){window.scrollTo(x,y)},60)});window.addEventListener("load",function(){S({kind:"ready"})})})();</script>`;
};
