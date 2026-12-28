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
  /** content에 붙인 「입금 계좌」(services/depositAccount.js). bank는 금융기관 코드 세 자리 */
  deposit: { type: { bank: String, account: String, holder: String, amount: Number }, default: undefined },
};
