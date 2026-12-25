/**
 * @file 이름 검사(#2801): 나누기 전에 서버가 본문에서 찾은 사람 정보(이름·아이디·전화번호·이메일·주민등록번호)를 보여 준다.
 * 「우리 학교」 저장, 공개 요청, 소유자의 「전체」 올리기가 함께 쓴다.
 * 서버는 찾은 것이 있으면 409로 멈춘다. 그때 목록을 보여 주고, 같은 단추를 다시 누르면 「그대로 진행」으로 보낸다.
 */
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { TNameCheck } from "types/template";
import style from "./template.module.scss";

/**
 * 이름 검사(#2801)에 걸려 멈춘 응답이면 찾은 것을 돌려준다(409, 서버 controllers/templateSharing.js).
 * 「우리 학교」 저장, 공개 요청, 소유자의 「전체」 올리기가 같은 모양으로 멈춘다. 아니면 null
 */
export const nameCheckOf = (err: any): TNameCheck | null => {
  const found = err?.response?.status === 409 && err.response.data?.nameCheck;
  return found && Array.isArray(found.findings) ? (found as TNameCheck) : null;
};

/**
 * 이름 검사 문턱을 거치는 보내기.
 *  - send(work): work(accept)를 부른다. 이름 검사에 걸리면 found를 채우고 undefined를 돌려준다(다른 실패는 던진다).
 *    찾은 것을 보여 준 뒤에 다시 부르면 accept가 true다(처음에는 값이 없다).
 *  - reset(): 보내는 내용이 바뀌었을 때(이름·범위·대상) 찾은 것을 지운다.
 */
export const useNameCheck = () => {
  const [found, setFound] = useState<TNameCheck | null>(null);
  const shown = useRef(false);

  const reset = useCallback(() => {
    shown.current = false;
    setFound(null);
  }, []);

  const send = useCallback(
    async <T,>(work: (accept?: true) => Promise<T>): Promise<T | undefined> => {
      try {
        const done = await work(shown.current || undefined);
        reset();
        return done;
      } catch (err) {
        const check = nameCheckOf(err);
        if (!check) throw err;
        shown.current = true;
        setFound(check);
        return undefined;
      }
    },
    [reset],
  );

  return { found, send, reset };
};

/** 찾은 것 목록. 줄마다 찾은 글자, 앞뒤 글, 종류 */
const NameCheckList = ({ check }: { check: TNameCheck }) => {
  const { t } = useTranslation("common");
  const more = check.total - check.findings.length;
  return (
    <section
      className={style.nameCheck}
      role="alert"
      aria-label={t("template.nameCheck.title")}
    >
      <div className={style.nameCheckTitle}>
        {t("template.nameCheck.title")} {check.total}
      </div>
      <ul className={style.rows}>
        {check.findings.map((one) => (
          <li key={`${one.type}:${one.text}`} className={style.row}>
            <span className={`${style.rowLabel} ${style.rowGrow}`}>
              <strong>{one.text}</strong>
              {one.count > 1 && ` ×${one.count}`}
              {one.excerpt !== one.text && (
                <span className={style.nameCheckExcerpt}>{one.excerpt}</span>
              )}
            </span>
            <span className={style.rowMeta}>
              {[one.where, t(`template.nameCheck.type.${one.type}`)]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </li>
        ))}
        {more > 0 && (
          <li className={style.row}>
            <span className={style.rowMeta}>
              {t("template.nameCheck.more", { n: more })}
            </span>
          </li>
        )}
      </ul>
    </section>
  );
};

export default NameCheckList;
