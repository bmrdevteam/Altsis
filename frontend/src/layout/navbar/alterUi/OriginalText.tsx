/**
 * 다른 언어 화면에서 옮길 글이 없는 서버의 한국어 시스템 글을 **감추지 않고** 접어 둔다.
 *
 * 확인 카드의 주석·요약, 저장 결과, 실패 까닭처럼 사용자가 판단에 쓰는 글은 번역이 없어도 사라지면 안 된다.
 * 화면에는 그 언어의 안내 글을 보이고, 서버가 준 글은 「원문 보기」로 펼쳐 볼 수 있다(접혀 있어도 DOM에 있다).
 * 확인 카드에서 옮긴 글이 하나도 없는 요약·주석은 처음부터 펼쳐 둔다: 무엇을 바꾸는지 모르고 누르게 하는 것이 한국어가 보이는 것보다 나쁘다.
 * 한국어 화면은 이 컴포넌트를 그리지 않는다(parts에 original이 없다).
 */
import i18n from "i18n";
import style from "../Alter.module.scss";
import type { TSystemParts } from "./say";

/** 접힌 원문. text가 없으면 아무것도 그리지 않는다. */
const OriginalText = ({ text, open }: { text?: string | null; open?: boolean }) =>
  text ? (
    <details className={style.originalText} open={open || undefined}>
      <summary>{i18n.t("alter:original.show")}</summary>
      <div lang="ko" data-original="">{text}</div>
    </details>
  ) : null;

/**
 * 화면 글과(있으면) 접힌 원문. openWhole: 옮긴 글이 하나도 없으면(parts.open) 원문을 처음부터 펼친다 —
 * 확인 카드의 요약·주석에 쓴다. 번역이 붙으면 사라지는 임시 상태다(#2728).
 */
export const WithOriginal = ({ parts, openWhole }: { parts: TSystemParts; openWhole?: boolean }) => (
  <>
    {parts.text}
    <OriginalText text={parts.original} open={openWhole && parts.open} />
  </>
);

export default OriginalText;
