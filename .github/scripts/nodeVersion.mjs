/**
 * Node.js 버전 하나. 버전은 저장소 뿌리의 .nvmrc 한 곳에서 정한다.
 *
 * 2026-12-31: 시험판이 Node.js 20을 여덟 달 동안 지원이 끝난 채로 쓰고 있었다. 버전이 Dockerfile·워크플로·문서에 따로
 * 적혀 있고 지원이 끝나는 날을 보는 곳이 없었다. 화면 배포는 버전을 정하지 않아 러너에 깔린 버전으로 빌드됐다.
 * 워크플로는 .nvmrc를 읽는다. Dockerfile은 자기 폴더 밖을 읽지 못해 숫자를 적으므로, 어긋나면 이 검사가 막는다.
 */

/** 보안 지원이 끝나는 날. 공식 일정: https://github.com/nodejs/Release (schedule.json) */
export const SUPPORT_ENDS = {
  20: "2026-04-30",
  22: "2027-04-30",
  24: "2028-04-30",
  26: "2029-04-30",
};

/** 끝나기 이만큼 앞에서부터 알린다. */
export const WARN_DAYS = 180;

const DAY = 24 * 60 * 60 * 1000;

/** ".nvmrc" 글 → 주 버전. "24", "v24.1.0"은 읽고 "lts/*"처럼 움직이는 이름은 읽지 않는다. */
export const majorOf = (text) => {
  const m = /^v?(\d+)(\.\d+){0,2}$/.exec(String(text || "").trim());
  return m ? Number(m[1]) : null;
};

/** Dockerfile의 node 이미지가 .nvmrc와 같은가. */
export const checkDockerfile = ({ file, text, major }) => {
  const images = [...text.matchAll(/^FROM\s+(?:\S+\/)?node(?::(\S+))?/gim)].map((m) => m[1] || "");
  return images
    .filter((tag) => Number(/^(\d+)(?![\d])/.exec(tag)?.[1]) !== major)
    .map((tag) => `${file}: node 이미지가 ${tag || "버전 없음"}입니다. .nvmrc(${major})와 맞춰 주세요.`);
};

/** 워크플로는 숫자를 적지 않고 .nvmrc를 읽는가. Yarn으로 설치하면서 Node.js를 정하지 않은 것도 잡는다. */
export const checkWorkflow = ({ file, text }) => {
  const problems = [];
  if (/^\s*node-version:/m.test(text)) {
    problems.push(`${file}: node-version 대신 node-version-file: .nvmrc를 쓰세요.`);
  }
  const setups = text.match(/uses:\s*actions\/setup-node@/g)?.length ?? 0;
  const reads = text.match(/^\s*node-version-file:\s*\.nvmrc\s*$/gm)?.length ?? 0;
  if (setups > reads && !problems.length) {
    problems.push(`${file}: setup-node가 .nvmrc를 읽지 않습니다.`);
  }
  if (!setups && /^\s*(run:\s*)?yarn\b/m.test(text)) {
    problems.push(`${file}: Node.js를 정하지 않아 러너에 깔린 버전으로 빌드됩니다. setup-node를 넣으세요.`);
  }
  return problems;
};

/** 문서가 적은 주 버전이 .nvmrc와 같은가. 「Node.js 24」·「Node.js** | 24.x」·「nvm install 24」·「node:24-」를 읽는다. */
export const checkDoc = ({ file, text, major }) =>
  text.split("\n").flatMap((line, i) => {
    const found = [
      ...line.matchAll(/(?:Node\.js\W{1,8}|nvm install |\bnode:)(\d{2})(?=\D|$)/g),
    ].map((m) => Number(m[1]));
    return found.some((n) => n !== major) ? [`${file}:${i + 1}: Node.js 버전이 .nvmrc(${major})와 다릅니다.`] : [];
  });

/**
 * 지원이 끝나 가는가. 끝난 날 다음부터는 실패, WARN_DAYS 안이면 알림.
 * @returns {{ level: "ok" | "warn" | "fail", message?: string }}
 */
export const checkSupport = ({ major, today }) => {
  const end = SUPPORT_ENDS[major];
  if (!end) {
    return { level: "fail", message: `Node.js ${major}의 지원이 끝나는 날을 nodeVersion.mjs의 SUPPORT_ENDS에 적어 주세요.` };
  }
  const left = Math.round((Date.parse(end) - Date.parse(today)) / DAY);
  if (left < 0) return { level: "fail", message: `Node.js ${major}의 보안 지원이 ${end}에 끝났습니다. 새 LTS로 올려 주세요.` };
  if (left <= WARN_DAYS) return { level: "warn", message: `Node.js ${major}의 보안 지원이 ${end}에 끝납니다(${left}일 남음).` };
  return { level: "ok" };
};
