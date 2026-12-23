import { Trans } from "react-i18next";
import type { ComponentProps } from "react";

/**
 * 사람이 쓴 글(제목·이름)을 values로 넣는 문장용 Trans(#2597).
 * 보통 Trans는 값을 문장에 넣은 뒤 태그를 읽어, 「<1단원> 정리」 같은 제목의 꺾쇠를 태그로 보고 글과 문장을 지웠다.
 * 값만 이스케이프해 넣고(escapeValue) 다 읽은 뒤 되돌려(shouldUnescape) 제목이 쓴 그대로 보인다.
 * values에 사람이 쓴 글이 들어가면 Trans 대신 이것을 쓴다.
 */
const UserTextTrans = (props: ComponentProps<typeof Trans>) => (
  <Trans {...props} tOptions={{ ...(props.tOptions || {}), interpolation: { escapeValue: true } }} shouldUnescape />
);

export default UserTextTrans;
