/**
 * AI 챗봇 문항의 자리. 챗봇이 닫힌 사람(학교가 학생에게 닫았거나 예외 목록의 「비허용」)에게는
 * 챗봇 대신 교사가 적은 「AI를 쓰지 않는 학생이 할 일」을 보인다. 이미 나눈 대화가 있으면 읽기만 한다.
 */
import { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import FormAiChatField from "./FormAiChatField";
import { isExpiredAiChat, isWithoutAiAnswer, parseAiChatSummary } from "./formAiChat";
import style from "./altBoard.module.scss";

type Props = ComponentProps<typeof FormAiChatField> & { closed?: boolean };

const FormAiChatAnswer = ({ closed, ...chat }: Props) => {
  const { t } = useTranslation("forms");
  const instead = chat.disabled ? isWithoutAiAnswer(chat.value) : closed;
  if (chat.disabled && isExpiredAiChat(chat.value)) return <div className={style.aiChatWithout}>{t("aiChat.expired")}</div>;
  if (!instead) return <FormAiChatField {...chat} />;
  return (
    <>
      {parseAiChatSummary(chat.value) && <FormAiChatField {...chat} disabled />}
      <div className={style.aiChatWithout}>
        <strong>{t("aiChat.withoutAiTitle")}</strong>
        {String(chat.field.validation?.withoutAi || "").trim() || t("aiChat.withoutAiEmpty")}
      </div>
    </>
  );
};

export default FormAiChatAnswer;
