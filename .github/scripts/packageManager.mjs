/**
 * 패키지 관리자 하나(#2179). 백엔드·프론트엔드는 각각 잠금 파일을 하나만 둔다.
 *
 * 2026-12-19 #2179: backend에서 `npm ci`가 실패했다. 원인은 잠금 파일 하나가 깨진 것이 아니라, 패키지 관리자를
 * 세 곳이 다르게 말한 것이었다: package.json의 packageManager는 yarn@3.2.3, 실제 잠금 파일 yarn.lock은 Yarn classic(v1),
 * 그리고 오래전 손이 멈춘 package-lock.json. CI·Dockerfile은 packageManager 칸을 지우고 설치하는 우회로 버텼다.
 * 이 검사는 그 셋이 다시 갈라지지 않게 본다. 설치 자체가 잠금 파일과 맞는지는 `yarn install --frozen-lockfile`이 본다.
 */

/** yarn.lock 머리말로 Yarn 주 버전을 읽는다. classic은 "yarn lockfile v1", Berry는 __metadata 칸을 쓴다. */
export const yarnLockMajor = (lockText) => {
  const text = String(lockText || "");
  if (/^# yarn lockfile v1\s*$/m.test(text)) return 1;
  if (/^__metadata:\s*$/m.test(text)) return 2; // Berry(2 이상). 주 버전 하나로는 갈리지 않으니 2 이상으로 본다.
  return null;
};

/** "yarn@1.22.22" → { name: "yarn", major: 1 } */
export const parsePackageManager = (value) => {
  const m = /^([a-z]+)@(\d+)\./.exec(String(value || "").trim());
  return m ? { name: m[1], major: Number(m[2]) } : null;
};

/**
 * 한 패키지 폴더의 문제 목록(빈 배열이면 통과).
 * @param {{ dir: string, packageJson: object, files: string[], yarnLock?: string|null }} input
 *   files: 그 폴더에서 git이 추적하는 잠금 파일 이름들
 */
export const checkPackageDir = ({ dir, packageJson, files, yarnLock = null }) => {
  const problems = [];
  const has = (name) => files.includes(name);
  const locks = ["yarn.lock", "package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml"].filter(has);
  if (locks.length !== 1) {
    problems.push(`${dir}: 잠금 파일은 하나여야 합니다(지금 ${locks.length ? locks.join(", ") : "없음"}).`);
  }
  if (has("yarn.lock")) {
    const lockMajor = yarnLockMajor(yarnLock);
    const declared = parsePackageManager(packageJson?.packageManager);
    if (packageJson?.packageManager && !declared) {
      problems.push(`${dir}: packageManager 값(${packageJson.packageManager})을 읽을 수 없습니다.`);
    } else if (declared && declared.name !== "yarn") {
      problems.push(`${dir}: yarn.lock을 쓰는데 packageManager가 ${declared.name}입니다.`);
    } else if (declared && lockMajor !== null && (lockMajor === 1) !== (declared.major === 1)) {
      problems.push(
        `${dir}: packageManager(yarn@${declared.major})와 yarn.lock 형식(${lockMajor === 1 ? "classic v1" : "Berry"})이 다릅니다.`,
      );
    }
  }
  return problems;
};
