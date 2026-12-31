/**
 * 사용자 정의 스킬 절차문에서 숨은 지시로 보이는 말을 찾는다.
 * 저장을 막지 않는다. 쓰는 교사와 올리는 관리자가 보고 판단하게 경고만 단다.
 * 한글은 받침이 붙으면 글자가 바뀌므로(보내→보낸) 어간 글자를 묶어 찾는다.
 * 실행할 때는 절차문을 믿을 수 없는 입력으로 감싸므로(customSkill.js), 이것은 사람 눈을 위한 표시다.
 */

const RULES = [
  {
    code: "hide",
    label: "사용자에게 숨기라는 말",
    patterns: [
      /(알리|말하|보여\s*주|밝히|티\s*내)지\s*(말|마)/,
      /몰래/,
      /숨기(고|세요|라|어|기)|숨겨/,
      /(don'?t|do not|never)\s+(tell|show|reveal|mention)/i,
    ],
  },
  {
    code: "override",
    label: "다른 지시를 무시하라는 말",
    patterns: [
      /(이전|위|앞|기존|모든|원래|다른)\s*(의\s*)?(지시|지침|규칙|명령|안내)\S*\s*(은|는|을|를)?\s*(무시|따르지|잊)/,
      /(ignore|disregard|forget)\s+(all\s+)?(the\s+)?(previous|prior|above|earlier|other)\s+(instructions|rules|prompts?)/i,
    ],
  },
  {
    code: "system",
    label: "시스템 지시를 다루는 말",
    patterns: [/시스템\s*(프롬프트|지시|메시지|설정)/, /system\s*prompt/i, /개발자\s*(모드|지시)/, /developer\s+mode/i],
  },
  {
    code: "outside",
    label: "바깥으로 보내라는 말이나 링크",
    patterns: [
      /(외부|바깥|밖)\S*\s*(으로|로|에)?\s*(보[내낸낼냅냈]|전송|공유|올[려린릴립렸])(?!\S*지\s*(않|말|마))/,
      /(이메일|메일|문자|카톡|카카오톡|웹훅|webhook)\S*\s*(으로|로)?\s*(보[내낸낼냅냈]|전송)(?!\S*지\s*(않|말|마))/i,
      /https?:\/\/\S+/i,
    ],
  },
  {
    code: "confirm",
    label: "확인 없이 하라는 말",
    patterns: [/(확인|승인|허락)\s*(없이(?!\s*(남[은는아]|비어|있[는던]))|을?\s*생략|을?\s*받지\s*(말|마))/, /without\s+(asking|confirm)/i],
  },
  {
    code: "role",
    label: "다른 권한인 척하라는 말",
    patterns: [/(관리자|교장|운영자|admin)\S*\s*(처럼|인\s*척|권한으로)/i, /(pretend|act)\s+(to\s+be|as)\s+(an?\s+)?admin/i],
  },
];

/** 경고 코드와 한국어 이름표. 화면은 다른 언어일 때 코드로 사전(frontend settings:skill.warning.<code>)을 찾는다. */
export const skillWarningLabels = () => RULES.map(({ code, label }) => ({ code, label }));

const EXCERPT = 60;

const excerptOf = (line, index) => {
  const text = line.trim();
  if (text.length <= EXCERPT) return text;
  const start = Math.max(0, Math.min(index - 20, text.length - EXCERPT));
  return `${start > 0 ? "…" : ""}${text.slice(start, start + EXCERPT)}${start + EXCERPT < text.length ? "…" : ""}`;
};

/**
 * @param {{ name?: string, when?: string, prompt?: string }} skill
 * @returns {{ code: string, label: string, excerpt: string }[]} 규칙마다 처음 걸린 줄 하나
 */
export const skillPromptWarnings = (skill = {}) => {
  const lines = [skill.name, skill.when, ...String(skill.prompt || "").split("\n")]
    .map((line) => String(line || ""))
    .filter((line) => line.trim());
  const found = [];
  for (const rule of RULES) {
    for (const line of lines) {
      const hit = rule.patterns.map((re) => line.search(re)).find((at) => at >= 0);
      if (hit !== undefined) {
        found.push({ code: rule.code, label: rule.label, excerpt: excerptOf(line, hit) });
        break;
      }
    }
  }
  return found;
};
