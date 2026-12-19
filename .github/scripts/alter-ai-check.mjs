#!/usr/bin/env node
/**
 * 시험 서버 학원의 AI 설정과 그 키로 쓸 수 있는 모델 목록을 읽기만 한다(#2179 승급 대상 고르기).
 * 쓰기 없음: GET /api/academies?academyId=, POST /api/ai/models({academyId}, 학원에 저장된 키로 모델 목록만 받음).
 * 키는 서버가 돌려주지 않고 이 로그에도 찍지 않는다. 비밀값은 alter-eval과 같은 측정용 관리자.
 */
const env = process.env;
const base = (env.ALTER_EVAL_BASE || "https://next.altsis.org").replace(/\/$/, "");
const academyId = String(env.ALTER_EVAL_ACADEMY || "alt").trim();

const login = await fetch(`${base}/api/users/login/local`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ academyId, userId: String(env.ALTER_EVAL_USER_ID || "").trim(), password: String(env.ALTER_EVAL_PASSWORD || "").trim() }),
});
if (!login.ok) throw new Error(`로그인 실패(HTTP ${login.status})`);
const cookie = (typeof login.headers.getSetCookie === "function" ? login.headers.getSetCookie() : [login.headers.get("set-cookie") || ""])
  .filter(Boolean).map((c) => c.split(";")[0]).join("; ");
const call = async (path, init = {}) => {
  const res = await fetch(`${base}/api${path}`, { ...init, headers: { "Content-Type": "application/json", Cookie: cookie, ...(init.headers || {}) } });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

const { body: me } = await call("/users/current");
console.log(`측정 계정 권한: ${me?.user?.auth || "?"}`);
const { status, body } = await call(`/academies?academyId=${encodeURIComponent(academyId)}`);
const a = body?.academy || {};
console.log(`학원 ${academyId} (HTTP ${status}): aiEnabled=${a.aiEnabled} aiProvider=${a.aiProvider} aiModel=${a.aiModel} aiKeySource=${a.aiKeySource ?? "(없음: 자체 키 유무로 정함)"}`);
for (const provider of ["", "openai"]) {
  const out = await call("/ai/models", { method: "POST", body: JSON.stringify({ academyId, ...(provider ? { provider } : {}) }) });
  const ids = (out.body?.models || []).map((m) => (typeof m === "string" ? m : m?.id || m?.name)).filter(Boolean);
  console.log(`모델 목록(${provider || "학원 공급자"}, HTTP ${out.status}${out.body?.error ? `, ${out.body.error}` : ""}${out.body?.message ? `, ${out.body.message}` : ""}): ${ids.length}개`);
  console.log(ids.filter((id) => !provider || /^(gpt|o\d|chatgpt)/i.test(id)).join("\n"));
}
// 측정용 모델 목록(#2190): 학원 자체 키와 소유자 기본 키로 쓸 수 있는 모델 이름.
const ev = await call("/ai/alter/eval/models");
const eff = ev.body?.effective || {};
console.log(`측정용 모델 목록 HTTP ${ev.status}, 저장된 학원 모델 ${ev.body?.academyModel || "?"}, 실제로 쓰는 것: ${eff.source} 키 ${eff.provider} ${eff.model}`);
for (const one of ev.body?.lists || []) {
  const ids = one.models.filter((id) => one.provider !== "openai" || /^(gpt|o\d|chatgpt)/i.test(id));
  console.log(`- ${one.source} 키(${one.provider})${one.error ? ` 오류 ${one.error}` : ""}: ${ids.length}개`);
  if (one.provider !== "gemini") console.log(ids.join("\n"));
}
