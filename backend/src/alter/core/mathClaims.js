/**
 * 글에 적은 셈과 풀이가 맞는지 코드로 셈한다. No domain imports.
 * 서술형 정답이 「x²+3x−40=0 → (x+5)(x−8)=0」으로 틀린 채 정답·이원목적분류표·채점 기준에 실렸다(2026-12-28 #2847 44묶음).
 * 보는 것 셋: 수로만 된 등식, 인수분해한 식과 편 식, 이차방정식 뒤에 적은 해. 셈할 줄 모르는 꼴은 세지 않는다.
 */
const SUPER = { "⁰": 0, "¹": 1, "²": 2, "³": 3, "⁴": 4 };
const POINTS = [0, 1, -1, 2, -3, 5, 0.5];
const MAX_FOUND = 6;

const normal = (text) =>
  String(text || "")
    .replace(/[*]{2}|`|\$/g, "")
    .replace(/[−–]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/[⁰¹²³⁴]/g, (one) => `^${SUPER[one]}`)
    .replace(/(\d),(?=\d{3}(?!\d))/g, "$1");

const TOKEN = /\s*(\d+(?:\.\d+)?|[a-z]|[-+*/÷^()])/y;

/** 식을 읽어 값을 셈하는 함수로. 읽지 못하면 null. */
const compiled = (text) => {
  const tokens = [];
  const source = text.trim();
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < source.length) {
    const hit = TOKEN.exec(source);
    if (!hit) return null;
    tokens.push(hit[1]);
  }
  const letters = new Set(tokens.filter((one) => /[a-z]/.test(one)));
  if (!tokens.length || letters.size > 1) return null;
  const evaluate = (x) => {
    let at = 0;
    const atom = () => {
      const one = tokens[at];
      at += 1;
      if (one === "(") {
        const value = sum();
        if (tokens[at] !== ")") throw new Error("paren");
        at += 1;
        return value;
      }
      if (one === "-") return -power();
      if (/^[a-z]$/.test(one || "")) return x;
      if (/^\d/.test(one || "")) return Number(one);
      throw new Error("atom");
    };
    const power = () => {
      const base = atom();
      if (tokens[at] !== "^") return base;
      at += 1;
      return base ** atom();
    };
    // 「2/3 ÷ 1/4」의 빗금은 분수다: 나눗셈표보다 먼저 묶는다.
    const fraction = () => {
      let value = power();
      while (tokens[at] === "/") {
        at += 1;
        value /= power();
      }
      return value;
    };
    const product = () => {
      let value = fraction();
      while (at < tokens.length && !["+", "-", ")"].includes(tokens[at])) {
        const sign = tokens[at];
        if (sign === "*" || sign === "÷") at += 1;
        else if (/^\d/.test(sign)) throw new Error("mixed"); // 「1 1/2」 같은 대분수나 떨어진 수
        const next = fraction();
        value = sign === "÷" ? value / next : value * next;
      }
      return value;
    };
    const sum = () => {
      let value = product();
      while (tokens[at] === "+" || tokens[at] === "-") {
        const sign = tokens[at];
        at += 1;
        value += sign === "+" ? product() : -product();
      }
      return value;
    };
    const value = sum();
    if (at !== tokens.length) throw new Error("rest");
    return value;
  };
  try {
    evaluate(1);
  } catch {
    return null;
  }
  return { evaluate, letter: [...letters][0] || "", operators: tokens.filter((one) => /^[-+*/÷^]$/.test(one)).length, factored: /\)\s*\*?\s*\(|\)\s*\^/.test(source), text: source };
};

const near = (a, b, slack = 1e-6) => Math.abs(a - b) <= slack * Math.max(1, Math.abs(a), Math.abs(b));
/** 적은 자리까지 반올림한 값이면 맞는 것으로 본다(10/3=3.33). */
const rounded = (value, text) => near(value, Number(text), 0) || Math.abs(value - Number(text)) <= 0.5 * 10 ** -((text.split(".")[1] || "").length) + 1e-9;
const same = (a, b) => POINTS.every((x) => near(a.evaluate(x), b.evaluate(x)));
/** 한쪽을 상수배한 식(양변을 2로 나눔)도 같은 방정식이다. */
const proportional = (a, b) => {
  const at = POINTS.find((x) => Math.abs(b.evaluate(x)) > 1e-9);
  if (at === undefined) return false;
  const times = a.evaluate(at) / b.evaluate(at);
  return Math.abs(times) > 1e-9 && POINTS.every((x) => near(a.evaluate(x), times * b.evaluate(x)));
};

const EXPRESSION = /[-+*/÷^().\d\sa-z]+(?:=[-+*/÷^().\d\sa-z]+)+/g;
/** 식 앞에 붙은 글머리표와 문항 번호 「- 」·「3. 」·「(2) 」. */
const LEAD = /^\s*(?:[-*+]\s+)?(?:(?:\(?\d{1,2}\)|\d{1,2}\.)\s+)?/;

const equationsIn = (line) =>
  [...line.matchAll(EXPRESSION)].flatMap(({ 0: raw, index }) => {
    // 등식 옆에 낱말·단위가 붙은 것(「40분=…」·「3개」)은 어디까지가 식인지 모른다.
    if (!/^\s/.test(raw) && /[\p{L}\d%:.~]$/u.test(line.slice(0, index)) || /^[%:~]/.test(line.slice(index + raw.length))) return [];
    if (/[/÷]/.test(raw) && /^\p{L}/u.test(line.slice(index + raw.length))) return []; // 「40/40 = 60분」처럼 단위를 바꾼 셈
    if (raw.includes(" / ")) return []; // 빗금으로 나란히 적은 두 식일 수 있다
    const sides = raw.replace(LEAD, "").replace(/[.\s]+$/, "").split("=").map(compiled);
    return sides.some((one) => !one) ? [] : [{ sides, raw: raw.trim() }];
  });

const wrongIn = (line) => {
  const found = [];
  let equation = null; // 이 줄에서 앞서 나온 「… = 0」
  for (const { sides, raw } of equationsIn(line)) {
    const [left, right] = [sides[0], sides[sides.length - 1]];
    if (sides.every((one) => !one.letter)) {
      const base = left.evaluate(0);
      for (const one of sides.slice(1)) {
        const value = one.evaluate(0);
        const fine = one.operators ? near(base, value) : rounded(base, one.text);
        if (left.operators && !fine) found.push(`${raw}: ${left.text}의 값은 ${Number(base.toFixed(4))}`);
      }
      continue;
    }
    if (sides.length !== 2) continue;
    if (left.letter && left.letter === right.letter && left.factored !== right.factored && !same(left, right)) found.push(`${raw}: 두 식을 펴면 서로 다름`);
    if (left.operators && !right.letter && right.evaluate(0) === 0) {
      if (equation?.letter === left.letter && equation.factored !== left.factored && !proportional(equation, left)) found.push(`${equation.text}=0 과 ${left.text}=0: 펴면 서로 다른 식`);
      equation = equation || left;
    } else if (equation && left.text === equation.letter && !right.letter && !near(equation.evaluate(right.evaluate(0)), 0, 0.02)) {
      found.push(`${left.text}=${right.text}: ${equation.text}=0 에 넣으면 ${Number(equation.evaluate(right.evaluate(0)).toFixed(4))}`);
    }
  }
  return found;
};

/** @returns {string[]} 틀린 셈을 말하는 글 */
export const wrongMath = (text) => [...new Set(normal(text).split("\n").flatMap((line) => line.split("|").flatMap(wrongIn)))].slice(0, MAX_FOUND);
