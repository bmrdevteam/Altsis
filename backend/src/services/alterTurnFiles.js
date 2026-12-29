/**
 * 이번 턴에 읽을 첨부 파일의 글 전체(#2830).
 *
 * 예전에는 화면이 함께 보낸 글의 앞 2,000자만 에이전트에 갔고, 다음 말부터는 표가 아니면 내용이 사라졌다. 긴 문서를 첨부하고
 * 「정리해 줘」라고 하면 첫 쪽만 읽고 답했다. 서버가 저장한 파일을 다시 읽어 전체를 들고 있다가
 *  - 모델에는 앞부분을 데이터 칸으로 싣고(길이 상한), 잘렸으면 그 사실과 전체 글자 수를 알린다.
 *  - 계산 도구(run_code)에는 FILES로 전체를 준다. 뒷부분 찾기와 표 셈은 그것으로 한다.
 */
import { dataBlock } from "../alter/core/untrusted.js";
import { maskSensitiveText } from "../alter/core/safety.js";
import { logger } from "../log/logger.js";
import { readTextAttachments, recentTextAttachmentKeys } from "./alterCarriedAttachments.js";

/** 파일 하나에서 들고 있을 글자 수. */
export const FILE_CHARS_MAX = 200_000;
/** 앞서 첨부한 파일을 다시 볼 사용자 말 수. 「그 표에서 3반만」처럼 몇 번 이어 묻는 일이 흔하다. */
export const CARRY_FILE_TURNS = 6;
/** 모델에 바로 싣는 글자 수(모든 파일 합). 앞서 첨부한 파일은 매 턴 실리므로 짧게 둔다. */
const SHOWN_NOW = 24_000;
const SHOWN_CARRIED = 8_000;

const textsOf = (attachments) => (Array.isArray(attachments) ? attachments : []).filter((one) => one?.kind === "text" && (one.text || one.key));
const cleanName = (name) => maskSensitiveText(String(name || "").replace(/[\s「」<>]+/g, " ").trim()).text.slice(0, 80) || "파일";

/**
 * @param {{ academyId: string, userId: string, conversationId?: string, attachments?: object[], getObject?: Function }} args
 * @returns {Promise<Array<{ name: string, text: string, carried: boolean }>>} 읽지 못한 파일은 화면이 보낸 글로 대신한다
 */
export const loadTurnFiles = async ({ academyId, userId, conversationId, attachments, getObject } = {}) => {
  const now = textsOf(attachments);
  try {
    const carried = !now.length;
    const wanted = carried ? (conversationId ? await recentTextAttachmentKeys({ academyId, userId, conversationId, turns: CARRY_FILE_TURNS }) : []) : now;
    const files = await Promise.all(
      wanted.slice(0, 3).map(async (one) => {
        const [read] = one.key ? await readTextAttachments([one], academyId, { getObject, maxChars: FILE_CHARS_MAX }) : [];
        const text = String(read?.text || one.text || "");
        return text ? { name: cleanName(one.name), text: maskSensitiveText(text).text, carried } : null;
      })
    );
    return files.filter(Boolean);
  } catch (err) {
    logger.warn(`alter turn files: ${String(err?.message || err).slice(0, 120)}`);
    return now.filter((one) => one.text).map((one) => ({ name: cleanName(one.name), text: maskSensitiveText(one.text).text, carried: false }));
  }
};

/** 짧은 파일이 남긴 몫을 긴 파일이 쓰게 나눈다. */
const shares = (lengths, budget) => {
  const out = lengths.map(() => 0);
  let left = budget;
  const order = lengths.map((_, i) => i).sort((a, b) => lengths[a] - lengths[b]);
  order.forEach((i, at) => {
    out[i] = Math.min(lengths[i], Math.floor(left / (order.length - at)));
    left -= out[i];
  });
  return out;
};

/** 모델에 싣는 글. 파일이 없으면 "". */
export const turnFilesData = (files) => {
  const list = Array.isArray(files) ? files : [];
  if (!list.length) return "";
  const shown = shares(list.map((file) => file.text.length), list.some((file) => !file.carried) ? SHOWN_NOW : SHOWN_CARRIED);
  return list
    .map((file, i) => {
      const cut = file.text.length > shown[i];
      const head = `${file.carried ? "앞서 첨부한" : "이번에 첨부한"} 파일 「${file.name}」(전체 ${file.text.length}자)`;
      const note = cut ? ` 가운데 앞 ${shown[i]}자입니다. 나머지는 run_code에서 FILES[${i}].text로 읽거나 찾으세요. 전체를 묻는 말에 앞부분만 보고 답하지 마세요.` : "입니다.";
      return `${head}${note}\n${dataBlock("attached_file", file.text.slice(0, shown[i]))}`;
    })
    .join("\n\n");
};
