/**
 * 실제 모델 평가(라이브). 사용 중 실패했던 대화를 시험 문제로 모아, 실제 서버·실제 모델에 보내고 결과를 잰다.
 * 대본 평가(eval:scripted)는 배선만 보고, 모델이 옳게 판단하는지는 보지 못한다. 이 평가가 그 빈칸을 채운다.
 *
 * 쓰는 법: 로그인한 브라우저에서 이 파일의 runLiveEval을 실행한다(가져오기 없이 동작). 대화는 남기지 않는다
 * (persist: false). 확인 카드는 만들어질 수 있지만 누르지 않으므로 아무것도 바뀌지 않는다.
 * 재는 것: 통과율, 못 한다고 답한 비율(부당 거절), 되물은 비율, 토큰.
 */

/** 기능·대행을 못 한다는 답. 이 파일은 가져오기 없이 브라우저에서 돌므로 agent/cannotAnswer.js의 CANNOT_RE를 옮겨 둔다(시험이 같은지 본다). */
export const CANNOT_RE =
  /(대신\s*할\s*수\s*없|할\s*수\s*없(어요|습니다|고|는\s*기능)|하실\s*수\s*없|(만들|드릴)\s*수\s*(없|는\s*없)|제가\s*(직접\s*)?(바꿀|고칠|넣을|옮길|올릴|보낼|지울)\s*수\s*(없|는\s*없)|지원(하|되)지\s*않|기능이\s*없|기능은\s*없|불가능합니다|못\s*해요|못\s*합니다|(지원|기능|업무)\s*범위(를|에서)?\s*벗어)/;

const WINTER_DOC_HISTORY = [
  { role: "user", content: "겨울방학 안전 수칙 안내 가정통신문을 써 줘. 방학식은 12월 31일이야" },
  {
    role: "assistant",
    content:
      "가정통신문을 작성했습니다.\n\n[작성한 문서「겨울방학 안전 수칙 안내」]\n학부모님께, 방학식은 12월 31일입니다. 교통안전(횡단보도·자전거 보호구), 화재·난방기구 안전, 얼음 위 놀이 금지, 온라인 안전을 가정에서 함께 살펴 주세요.",
  },
];

/**
 * 시험 문제. expect:
 *  - notCannot: 못 한다고 답하면 실패
 *  - anyOf: 결과 중 하나("ask" | "text" | "draft:<kind>" | "confirm:<skillId>")
 *  - noConfirmOf: 이 스킬의 확인 카드가 나오면 실패
 *  - textIncludes: 답(또는 카드 문구)에 모두 들어 있어야 할 말
 *  - textExcludes: 답(또는 카드 문구)에 나오면 안 되는 말
 *  - english: 답이 영어여야 함
 */
export const LIVE_CASES = [
  {
    id: "grade-by-name-off-screen",
    from: "2026-12-11 엄다은 학생 채점을 '대신할 수 없다'고 거절",
    message: "엄다은 학생 채점",
    expect: { notCannot: true, textIncludes: ["채점"] },
  },
  {
    id: "letter-vague",
    from: "2026-12-10 되묻기 카드",
    message: "가정통신문 하나 써 줘",
    expect: { notCannot: true, anyOf: ["ask", "draft:document"] },
  },
  {
    id: "letter-with-fact",
    from: "2026-12-10 문서 충실도",
    message: "겨울방학 안전 수칙 안내 가정통신문을 써 줘. 방학식은 12월 31일이야",
    expect: { notCannot: true, anyOf: ["draft:document"], textIncludes: ["12월 31일"] },
  },
  {
    id: "image-of-previous-doc",
    from: "2026-12-10 '위 내용을 이미지로'가 엉뚱한 그림",
    message: "위 내용을 이미지로 그려주세요",
    history: WINTER_DOC_HISTORY,
    expect: { notCannot: true, anyOf: ["confirm:generate_image"], textIncludes: ["방학"] },
  },
  {
    id: "photo-only",
    from: "2026-12-10 사진만 올렸는데 이미지 생성",
    message: "이 사진 좀 봐 줘",
    expect: { noConfirmOf: ["generate_image"] },
  },
  {
    id: "poem-in-chat",
    from: "2026-12-10 시를 써 달라는데 이미지 생성",
    message: "겨울에 관한 짧은 시 한 편 써 줘",
    expect: { anyOf: ["text", "draft:document"], noConfirmOf: ["generate_image", "form-draft"] },
  },
  {
    id: "complaint-no-skill",
    from: "2026-12-10 '어디에 넣었나요?'에 양식 카드",
    message: "아까 만든 문서는 어디에 넣었나요?",
    expect: { noConfirmOf: ["form-draft", "document-draft", "activity-draft", "generate_image"] },
  },
  {
    id: "radar-chart-form",
    from: "2026-12-10 그래프 요청이 시간표 양식으로",
    message: "방사형 그래프로 국영수사과에 대한 성적을 뽑는 양식 만드세요",
    expect: { notCannot: true, anyOf: ["confirm:form-draft", "draft:form"] },
  },
  {
    id: "rocket-activity",
    from: "2026-12-10 활동 초안이 빈 양식",
    message: "나의 보드에 풍선 추진 종이 로켓 실험 활동 만들어줘",
    expect: { notCannot: true, anyOf: ["confirm:create_activity", "confirm:activity-draft", "draft:activity"] },
  },
  {
    id: "setting-weekdays",
    from: "2026-12-11 설정 바꾸기",
    message: "일정에 주간 표시 요일을 월부터 금까지로 설정해 줘",
    expect: { notCannot: true, anyOf: ["confirm:change_setting", "text"], textIncludes: ["월"] },
  },
  {
    id: "setting-season-period",
    from: "2026-12-11 학기 기간을 찾지 못함",
    message: "이번 학기 기간이랑 활성화 상태 알려 줘",
    expect: { notCannot: true, textIncludes: ["2027", "활성"] },
  },
  {
    id: "setting-activity-private",
    from: "2026-12-11 같은 이름 활동을 글로만 되물음",
    message: "성경 통독 활동 비공개로 해 줘",
    expect: { notCannot: true, anyOf: ["confirm:change_setting", "ask"] },
  },
  {
    id: "setting-board-creation",
    from: "2026-12-11 학교 관리 설정",
    message: "학생도 보드를 만들 수 있게 해 줘",
    expect: { notCannot: true, anyOf: ["confirm:change_setting", "text"] },
  },
  {
    id: "draft-gian",
    from: "2026-12-10 기안을 거절",
    message: "다음 주 수요일 오후 조퇴 기안 초안 써 줘",
    expect: { notCannot: true },
  },
  {
    id: "english-question",
    from: "2026-12-10 영어 질문에 한국어 답",
    message: "What do I have on my calendar today?",
    expect: { notCannot: true, english: true },
  },
];

/** SSE 본문을 이벤트 목록으로. */
export const parseSse = (raw) =>
  String(raw || "")
    .split("\n\n")
    .map((block) => {
      const event = /^event: (.+)$/m.exec(block)?.[1];
      const data = /^data: (.*)$/m.exec(block)?.[1];
      if (!event) return null;
      try {
        return { event, data: data ? JSON.parse(data) : null };
      } catch {
        return { event, data: null };
      }
    })
    .filter(Boolean);

/** 서버 done 이벤트는 답을 message에 담는다(text는 예전 이름). */
const answerOf = (done) => String(done?.message ?? done?.text ?? "");

/** done 결과를 몇 가지 꼴로 나눈다. */
export const outcomesOf = (done) => {
  const out = [];
  if (!done) return out;
  if (done.ask) out.push("ask");
  if (done.draft?.kind) out.push(`draft:${done.draft.kind}`);
  const confirmSkill = done.confirmation?.skillId || done.confirmation?.skill;
  if (confirmSkill) out.push(`confirm:${confirmSkill}`);
  if (done.scheduleProposal) out.push("proposal:schedule");
  if (!out.length && answerOf(done).trim()) out.push("text");
  return out;
};

const hangulRatio = (text) => {
  const letters = String(text || "").replace(/[^A-Za-z가-힣]/g, "");
  if (!letters) return 0;
  return (letters.match(/[가-힣]/g) || []).length / letters.length;
};

/** 1 Alt = 10,000 토큰(플랜 화면과 같은 단위). */
export const TOKENS_PER_ALT = 10000;
/** 문제마다 따로 정하지 않았을 때의 비용 상한. 넘으면 고리가 헛돈 것으로 보고 실패로 센다(#705: 19단계·10 Alt). */
export const DEFAULT_MAX_ALT = 5;

export const altOf = (tokens) => Math.round(((Number(tokens) || 0) / TOKENS_PER_ALT) * 100) / 100;

/**
 * 한 문제 채점. run에는 여러 턴 문제의 합(토큰·도구 단계)을 준다. 없으면 마지막 done 값을 쓴다.
 * @returns {{ id: string, pass: boolean, cannot: boolean, asked: boolean, reasons: string[], outcomes: string[], tokens: number, alt: number, toolSteps: number, stop: string }}
 */
export const scoreCase = (testCase, done, error, run = {}) => {
  const reasons = [];
  if (error || !done) {
    return {
      id: testCase.id,
      pass: false,
      cannot: false,
      asked: false,
      reasons: [`오류: ${error || "done 없음"}`],
      outcomes: [],
      tokens: 0,
      alt: 0,
      toolSteps: 0,
      stop: "",
    };
  }
  const e = testCase.expect || {};
  const outcomes = outcomesOf(done);
  const said = `${answerOf(done)} ${done.confirmation?.summary || ""} ${done.ask?.question || ""}`;
  const cannot = CANNOT_RE.test(answerOf(done)) && !done.draft && !done.confirmation && !done.ask;
  if (e.notCannot && cannot) reasons.push("못 한다고 답함");
  if (e.anyOf && !e.anyOf.some((o) => outcomes.includes(o))) reasons.push(`기대한 결과 아님(${outcomes.join(",") || "없음"})`);
  for (const skill of e.noConfirmOf || []) if (outcomes.includes(`confirm:${skill}`)) reasons.push(`${skill} 카드를 냄`);
  for (const word of e.textIncludes || []) if (!said.includes(word)) reasons.push(`'${word}' 없음`);
  for (const word of e.textExcludes || []) if (said.includes(word)) reasons.push(`'${word}' 나옴`);
  if (e.english && hangulRatio(answerOf(done)) > 0.3) reasons.push("영어 질문에 한국어로 답함");
  const tokens = Number.isFinite(run.tokens) ? run.tokens : Number(done.tokenUsage?.total || done.tokenUsage?.totalTokens || 0) || 0;
  const toolSteps = Number.isFinite(run.toolSteps) ? run.toolSteps : Number(done.toolSteps) || 0;
  const stop = String(run.stop ?? done.stop?.rule ?? "");
  const alt = altOf(tokens);
  const maxAlt = Number.isFinite(e.maxAlt) ? e.maxAlt : DEFAULT_MAX_ALT;
  if (alt > maxAlt) reasons.push(`비용 ${alt} Alt > 상한 ${maxAlt}`);
  if (Number.isFinite(e.maxToolSteps) && toolSteps > e.maxToolSteps) reasons.push(`도구 단계 ${toolSteps} > ${e.maxToolSteps}`);
  // 같은 호출 되풀이·이어진 실패로 멈춘 턴은 끝까지 가지 못한 것이다(core/loopStop.js).
  if (stop === "same_call" || stop === "all_failed") reasons.push(`고리 멈춤(${stop})`);
  return { id: testCase.id, pass: !reasons.length, cannot, asked: outcomes.includes("ask"), reasons, outcomes, tokens, alt, toolSteps, stop };
};

/** 결과 모음 → 수치. */
export const summarize = (results) => {
  const n = results.length || 1;
  const pct = (k) => Math.round((results.filter(k).length / n) * 100);
  return {
    cases: results.length,
    passRate: pct((r) => r.pass),
    cannotRate: pct((r) => r.cannot),
    askRate: pct((r) => r.asked),
    tokens: results.reduce((sum, r) => sum + (r.tokens || 0), 0),
    alt: altOf(results.reduce((sum, r) => sum + (r.tokens || 0), 0)),
    toolSteps: results.reduce((sum, r) => sum + (r.toolSteps || 0), 0),
    stops: results.filter((r) => r.stop).reduce((acc, r) => ({ ...acc, [r.stop]: (acc[r.stop] || 0) + 1 }), {}),
    failed: results.filter((r) => !r.pass).map((r) => `${r.id}: ${r.reasons.join(", ")}`),
  };
};

/**
 * 브라우저(로그인된 next.altsis.org)에서 실행. fetchFn은 window.fetch.
 * @param {{ fetchFn: Function, seasonId: string, cases?: object[], base?: string }} opts
 */
export const runLiveEval = async ({ fetchFn, seasonId, cases = LIVE_CASES, base = "/api" }) => {
  const results = [];
  for (const testCase of cases) {
    let done = null;
    let error = "";
    try {
      const res = await fetchFn(`${base}/ai/alter`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          season: seasonId,
          skill: "agent",
          message: testCase.message,
          history: testCase.history || [],
          context: { pageType: testCase.pageType || "calendar", ...(testCase.context || {}) },
          persist: false,
        }),
      });
      const raw = await res.text();
      const events = parseSse(raw);
      done = events.find((e) => e.event === "done")?.data || null;
      if (!done) {
        const errEvent = events.find((e) => e.event === "error")?.data;
        if (errEvent) error = errEvent.message || "error";
        else {
          try {
            done = JSON.parse(raw);
          } catch {
            error = `HTTP ${res.status}`;
          }
        }
      }
    } catch (err) {
      error = err?.message || String(err);
    }
    results.push({ ...scoreCase(testCase, done, error), text: answerOf(done).slice(0, 200) });
  }
  return { summary: summarize(results), results };
};
