/** 문서에 찍히는 발급 정보 한 자리: 글자(날짜·번호), 서명 그림, 발급 전이면 흐린 이름(인쇄에는 나오지 않는다). */
import i18n from "i18n";
import { useEffect, useState } from "react";
import useDocIssueAPI from "hooks/useDocIssueAPI";
import { TIssueSignValue, TIssueValue } from "../../functions/issueFields";
import style from "./issueValue.module.scss";

type SignProps = { sign: TIssueSignValue; issueId: string; overlap: boolean };

const IssueSign = ({ sign, issueId, overlap }: SignProps) => {
  const { RDocIssueFileUrl } = useDocIssueAPI();
  const [url, setUrl] = useState("");
  const [broken, setBroken] = useState(false);
  const height = `${sign.height || 18}mm`;
  const name = i18n.t("editor:issue.signOf", { name: sign.originalName });

  useEffect(() => {
    let cancelled = false;
    setBroken(false);
    RDocIssueFileUrl(issueId, sign.key)
      .then((next) => !cancelled && setUrl(next))
      .catch(() => !cancelled && setBroken(true));
    return () => {
      cancelled = true;
    };
    // API 객체는 그릴 때마다 새로 만들어진다. 무엇을 읽을지는 아래 두 값이 정한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issueId, sign.key]);

  // 서명이 빠진 채 인쇄되지 않게, 못 읽으면 인쇄에도 보이는 글로 알린다.
  if (broken) return <span role="alert">{i18n.t("editor:issue.signBroken", { name: sign.originalName })}</span>;
  return (
    <span className={`${style.sign} ${overlap ? style.overlap : ""}`} style={{ height }}>
      {url && <img src={url} alt={name} style={{ height }} onError={() => setBroken(true)} />}
    </span>
  );
};

type Props = { value: TIssueValue; /** 앞에 글이 있으면 서명이 그 끝에 조금 겹친다 */ afterText: boolean };

const IssueValue = ({ value, afterText }: Props) => {
  switch (value.kind) {
    case "text":
      return <>{value.text}</>;
    case "sign":
      return <IssueSign sign={value.sign} issueId={value.issueId} overlap={afterText} />;
    case "slot":
      return <span className={style.slot}>{value.label}</span>;
    default:
      return null;
  }
};

export default IssueValue;
