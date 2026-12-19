/**
 * 서버 측정 요약(GET /api/ai/alter/eval/runs/:id의 run)을 Actions 요약·이슈에 붙일 짧은 글로.
 * 숫자와 떨어진 문제 id·까닭만 쓴다(답 원문은 서버에만 있음, 공개 저장소라서).
 */
const STATUS = { done: "끝남", running: "도는 중", failed: "실패", interrupted: "멈춤(서버 다시 뜸)" };
const COSTLY_SHOWN = 8;
const sec = (ms) => Math.round((Number(ms) || 0) / 100) / 10;
/** 갈래별 통과 한 줄: `doc 5/6 · lookup 7/8`. */
const groupLine = (by) =>
  Object.entries(by || {})
    .map(([name, g]) => `${name} ${g.passed}/${g.cases}`)
    .join(" · ");

export const formatSummary = (run, { base = "" } = {}) => {
  const lines = [
    `### Alter 측정 ${run.set} · ${STATUS[run.status] || run.status}`,
    "",
    `- 통과 **${run.passed}/${run.total}**${run.reused ? ` (지난 회차 통과 결과 ${run.reused}개 다시 씀)` : ""}`,
    `- 비용: 이번에 돈 문제 ${run.runAlt} Alt · 합계 ${run.alt} Alt · 캐시 읽은 입력 ${run.cachedShare}%`,
    run.models?.length ? `- 모델: ${run.models.join(", ")}` : "",
    run.ai ? `- 이 회차에만 쓴 설정: ${[run.ai.model, run.ai.effort && `추론 강도 ${run.ai.effort}`, run.ai.tools && `Gemini 도구 ${run.ai.tools}`, run.ai.tier && `초안 승급 ${run.ai.upper || run.ai.tier}`].filter(Boolean).join(" · ")}` : "",
    run.time ? `- 턴 응답 시간: 평균 ${sec(run.time.avgMs)}초 · 가운데 ${sec(run.time.p50Ms)}초 · 90번째 ${sec(run.time.p90Ms)}초 (턴 ${run.time.turns}개)` : "",
    run.error ? `- 오류: ${run.error}` : "",
  ].filter((l) => l !== null && l !== undefined);
  if (Object.keys(run.byDomain || {}).length) lines.push(`- 업무별 통과: ${groupLine(run.byDomain)}`);
  if (Object.keys(run.byFamily || {}).length) lines.push(`- 문제군별 통과: ${groupLine(run.byFamily)}`);
  const stages = run.stages || [];
  if (stages.length) {
    const calls = stages.reduce((n, s) => n + s.calls, 0);
    lines.push("", `단계별 모델 호출 (이번에 돈 문제, 모두 ${calls}번):`, "", "| 단계 | 호출 | 입력 | 그중 캐시 | 출력 | 호출당 글자: 지시·도구·대화 |", "|---|---:|---:|---:|---:|---|");
    for (const s of stages) {
      const c = s.avgChars;
      lines.push(`| ${s.stage} | ${s.calls} | ${s.in} | ${s.cached} | ${s.out} | ${c ? `${c.sys}·${c.tools}·${c.msgs}` : "-"} |`);
    }
  }
  const load = run.toolLoad || [];
  if (load.length) {
    lines.push("", "실렸지만 그 턴에 안 부른 도구 (모델 호출 기준, 많은 순):", "", load.map((t) => `\`${t.name}\` ${t.idle}/${t.loaded}(부른 턴 ${t.called})`).join(" · "));
  }
  const costs = run.costs || [];
  if (costs.length) {
    lines.push("", "문제별 비용 (이번에 돈 문제, Alt, ✗는 떨어짐):", "", costs.map((c) => `\`${c.id}\` ${c.alt}${c.ms ? `/${sec(c.ms)}초` : ""}${c.pass ? "" : "✗"}`).join(" · "));
    // 통과했는데 비싼 문제는 무엇을 더 돌았는지가 다음에 줄일 곳이다(떨어진 문제는 아래 목록에 도구가 있다).
    const costly = costs.filter((c) => c.pass && c.tools).sort((a, b) => b.alt - a.alt).slice(0, COSTLY_SHOWN);
    if (costly.length) {
      lines.push("", `통과했지만 비싼 문제 ${costly.length}개 (모델 호출 수 · 부른 도구):`);
      for (const c of costly) lines.push(`- \`${c.id}\` ${c.alt} Alt · 호출 ${c.calls ?? "-"}번${c.tools.length ? ` · ${c.tools.join(" → ")}` : " · 도구 없음"}`);
    }
  }
  const failures = run.failures || [];
  if (failures.length) {
    lines.push("", `떨어진 문제 ${failures.length}개:`);
    for (const f of failures.slice(0, 30)) lines.push(`- \`${f.id}\` (${f.alt} Alt) ${(f.reasons || []).join("; ")}${f.calls?.length ? ` · 부른 도구: ${f.calls.join(" → ")}` : ""}`);
    if (failures.length > 30) lines.push(`- …그 밖 ${failures.length - 30}개`);
  }
  // 턴 살핌(backend/src/alter/core/turnProbe.js): 앞 문서를 찾았는지, 부른 도구와 인자 길이, 끊김, 마지막 초안을 누가 만들었는지.
  const probes = run.probes || [];
  if (probes.length) {
    lines.push("", "턴 살핌 (문제·턴마다):");
    for (const p of probes) (p.turns || []).forEach((line, i) => lines.push(`- \`${p.id}\`${p.pass ? "" : "✗"} ${i + 1}턴: ${line}`));
  }
  lines.push("", `회차 id \`${run.id}\` · 답 원문은 시험 서버에서 로그인한 관리자만 봅니다${base ? ` (${base}/api/ai/alter/eval/runs/${run.id}?detail=1)` : ""}.`);
  return lines.filter((l, i, all) => !(l === "" && all[i - 1] === "")).join("\n");
};
