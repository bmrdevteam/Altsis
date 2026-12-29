const depositPrice = { _id: false, optionId: String, amount: Number };

/** AltForm 필드 가운데 응답값이 아니라 안내에 딸린 부분의 스키마 */

export const contentParts = {
  /** content / docResponse / aiChat 참고 파일 (응답값으로 저장되지 않음) */
  attachments: {
    type: [
      {
        originalName: { type: String, required: true },
        key: { type: String, required: true },
        mimeType: { type: String, default: "" },
        size: { type: Number },
      },
    ],
    default: undefined,
  },
  /** content / docResponse / aiChat 참고 링크 */
  links: {
    type: [
      {
        title: { type: String, default: "" },
        url: { type: String, required: true },
        ogTitle: { type: String, default: "" },
        ogDescription: { type: String, default: "" },
        ogImage: { type: String, default: "" },
      },
    ],
    default: undefined,
  },
  /** 「입금 계좌」(services/depositAccount.js). bank는 금융기관 코드 세 자리, prices는 보기마다의 금액 */
  deposit: {
    type: { _id: false, bank: String, account: String, holder: String, amount: Number, prices: { type: [depositPrice], default: undefined } },
    default: undefined,
  },
};
