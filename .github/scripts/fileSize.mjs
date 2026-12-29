/**
 * 큰 파일 성장 방지 래칫의 판정(#864). 노드 기본 모듈만 쓴다.
 * 목표는 줄 수를 줄이는 것이 아니라 책임을 나누는 것이다. 줄 수는 큰 파일에 계속 덧붙이는 것을 막는 신호로만 쓴다.
 */

export const NEW_FILE_LIMIT = 400;

/** 검사 대상: backend/src의 .js, frontend/src의 .ts·.tsx. 시험·픽스처·생성 파일·선언 파일은 뺀다. */
export const isTarget = (file) =>
  (/^backend\/src\/.+\.js$/.test(file) || /^frontend\/src\/.+\.tsx?$/.test(file)) &&
  !/(^|\/)__tests__\/|\.test\.|\.spec\.|(^|\/)fixtures?\/|\.generated\.|\.d\.ts$|(^|\/)setupTests\./.test(file);

export const countLines = (text) => {
  const value = String(text || "");
  if (!value) return 0;
  const lines = value.split("\n").length;
  return value.endsWith("\n") ? lines - 1 : lines;
};

/**
 * 이름을 박은 상한. 규칙 동결 대상(intent.js·work/skills.js)은 400줄보다 작아도 늘리지 않는다.
 * hint는 실패 메시지에 붙는 안내다.
 */
export const PINNED = Object.freeze({
  "backend/src/alter/routing/rules/intent.js": { hint: "규칙을 더하지 말고 라우팅 골든 케이스(#862)를 추가하세요. 세트는 backend/src/alter/eval/routing에 있습니다." },
  "backend/src/alter/skills/work/skills.js": { hint: "갈래 정규식을 늘리지 말고 라우팅 골든 케이스(#862)를 추가하세요." },
  "backend/src/services/aiSkills.js": { hint: "새 코드는 alter/ 아래 새 파일에 두세요." },
  "frontend/src/layout/navbar/AlterPanel.tsx": { hint: "새 기능은 훅·컴포넌트 파일로 나누고 AlterPanel에서는 호출만 더하세요." },
  "backend/src/alter/agent/runAlterAgent.js": { hint: "턴 단계는 agent/ 아래 새 파일로 나누세요." },
});

const MIN_REASON = 20;

/**
 * @param {Record<string, number>} sizes 대상 파일 → 지금 줄 수
 * @param {{ files: Record<string, number> }} baseline
 * @param {{ files: Record<string, { maxLines: number, reason: string }> }} exceptions
 * @param {{ targetSizeOf?: (file: string) => number | null, sourceSizeOf?: (file: string) => number | null }} [sides]
 *   PR이 합쳐질 브랜치(target)와 PR 쪽 브랜치(source)에서의 줄 수. 모르면 null.
 *   래칫은 "이 PR이 파일을 키우지 않기"다. 합친 결과가 기준선보다 커도, 대상 브랜치에 이미 그만큼 있었거나
 *   PR 쪽 브랜치의 파일이 기준선 안이면 이 PR이 키운 것이 아니다(남은 차이는 대상 브랜치에 먼저 들어간 내용).
 *   작업 브랜치(sweep)의 기준선만 보면, 다른 기능이 먼저 들어간 시험 서버 브랜치로 가는 반영 PR이 실패했다.
 *   inherited: 작업 PR에서 대상 브랜치에 이미 상한을 넘어 있던 파일(이 PR은 키우지 않음). 실패가 아니라 나눌 일 목록이다.
 */
export const checkSizes = (
  sizes,
  baseline,
  exceptions,
  { targetSizeOf = () => null, sourceSizeOf = () => null, ratchetOnTarget = false } = {}
) => {
  const errors = [];
  const shrunk = [];
  const inherited = [];
  const base = baseline?.files || {};
  const allowed = exceptions?.files || {};
  for (const [file, lines] of Object.entries(sizes)) {
    const pinned = PINNED[file];
    const limit = Object.prototype.hasOwnProperty.call(base, file) ? base[file] : NEW_FILE_LIMIT;
    // 작업 PR(→ alter-feature-sweep)은 대상 브랜치에서의 줄 수가 상한이다. 기준선 JSON을 손으로 낮추지 않아도
    // 한 번 줄어든 파일은 다시 늘 수 없다(래칫이 저절로 조인다). 기준선은 그보다 클 때도 상한으로 남는다.
    if (ratchetOnTarget && Object.prototype.hasOwnProperty.call(base, file)) {
      const onTarget = targetSizeOf(file);
      if (Number.isInteger(onTarget) && onTarget < base[file] && lines > onTarget) {
        errors.push(
          `${file}: 대상 브랜치의 ${onTarget}줄에서 ${lines}줄로 늘었습니다(기준선 ${base[file]}줄 안이어도 줄어든 파일은 다시 늘 수 없습니다).${pinned ? ` ${pinned.hint}` : " 늘린 책임을 새 파일로 나누세요."}`
        );
        continue;
      }
    }
    // 대상 브랜치에서 이미 상한을 넘은 파일은 이 PR이 키우지 않은 만큼은 통과시키고 따로 알린다(2026-12-17 사용자 「검사 바꾸기」).
    // 전에는 작업 PR마다 손대지 않은 큰 파일 10개로 실패해, 실패가 이 PR의 문제인지 알 수 없었다. 나누는 일은 따로 한다.
    if (ratchetOnTarget && lines > limit) {
      const onTarget = targetSizeOf(file);
      if (Number.isInteger(onTarget) && onTarget > limit) {
        if (lines <= onTarget) {
          inherited.push(`${file}: 대상 브랜치에서 이미 ${onTarget}줄(상한 ${limit}줄)`);
          continue;
        }
        errors.push(
          `${file}: 대상 브랜치에서 이미 상한 ${limit}줄을 넘은 ${onTarget}줄인데 ${lines}줄로 더 늘렸습니다.${pinned ? ` ${pinned.hint}` : " 늘린 책임을 새 파일로 나누세요."}`
        );
        continue;
      }
    }
    if (!ratchetOnTarget && lines > limit) {
      const onTarget = targetSizeOf(file);
      const onSource = sourceSizeOf(file);
      if (Number.isInteger(onTarget) && lines <= onTarget) continue;
      if (Number.isInteger(onSource) && onSource <= limit) continue;
    }
    if (Object.prototype.hasOwnProperty.call(base, file)) {
      if (lines > base[file]) {
        errors.push(`${file}: ${lines}줄로 기준선 ${base[file]}줄보다 늘었습니다.${pinned ? ` ${pinned.hint}` : " 늘린 책임을 새 파일로 나누세요."}`);
      } else if (lines < base[file]) shrunk.push(`${file}: ${base[file]} → ${lines}`);
      continue;
    }
    if (pinned) {
      errors.push(`${file}: 이름을 박은 상한 파일인데 기준선에 없습니다.`);
      continue;
    }
    if (lines <= NEW_FILE_LIMIT) continue;
    const exception = allowed[file];
    if (!exception) {
      errors.push(`${file}: 새 파일이 ${lines}줄로 ${NEW_FILE_LIMIT}줄을 넘습니다. 책임을 나누거나, 나누면 책임이 흐려지는 까닭을 .github/file-size-exceptions.json에 적고 사람 리뷰를 받으세요.`);
    } else if (String(exception.reason || "").trim().length < MIN_REASON) {
      errors.push(`${file}: 예외에 근거가 없습니다(${MIN_REASON}자 이상, 왜 나누면 책임이 흐려지는지).`);
    } else if (!Number.isInteger(exception.maxLines) || lines > exception.maxLines) {
      errors.push(`${file}: ${lines}줄로 예외 상한 ${exception.maxLines}줄을 넘습니다.`);
    }
  }
  for (const file of Object.keys(PINNED)) {
    if (!Object.prototype.hasOwnProperty.call(base, file)) errors.push(`${file}: 이름을 박은 상한이 기준선에 없습니다.`);
  }
  const gone = Object.keys(base).filter((file) => !Object.prototype.hasOwnProperty.call(sizes, file));
  return { errors, shrunk, gone, inherited };
};

/** 기준선을 낮추기만 한다. 늘거나 새로 생긴 파일은 올리지 않는다. 없어진 파일은 뺀다. */
export const lowerBaseline = (sizes, baseline) => {
  const files = {};
  for (const [file, max] of Object.entries(baseline?.files || {})) {
    if (!Object.prototype.hasOwnProperty.call(sizes, file)) continue;
    files[file] = Math.min(max, sizes[file]);
  }
  return { ...baseline, files };
};
