/**
 * 소유자가 「키 관리」에서 바꾸는 키. 칸 이름은 서버 환경 변수와 같다.
 * 서버가 켜질 때 필요한 것(DB_URL, REDIS_URL, session_key, ENCKEY…)은 여기에 둘 수 없다: 이 값을 읽으려면 DB가 먼저 열려야 한다.
 */

/** secret: 저장한 뒤 다시 보여 주지 않는다. need: 이것이 모두 있어야 켜진다 */
export const SERVICE_KEYS = Object.freeze({
  google: Object.freeze({
    fields: Object.freeze([
      Object.freeze({ name: "GOOGLE_CLIENT_ID", secret: false, need: true, shape: /^[\w-]+\.apps\.googleusercontent\.com$/ }),
      Object.freeze({ name: "GOOGLE_CLIENT_SECRET", secret: true, need: true, shape: /^\S{10,200}$/ }),
      Object.freeze({ name: "GOOGLE_PICKER_API_KEY", secret: true, need: false, shape: /^[\w-]{20,200}$/ }),
      Object.freeze({ name: "GOOGLE_CLOUD_PROJECT_NUMBER", secret: false, need: false, shape: /^\d{4,20}$/ }),
    ]),
  }),
  pixabay: Object.freeze({
    fields: Object.freeze([Object.freeze({ name: "PIXABAY_API_KEY", secret: true, need: true, shape: /^[\w-]{10,200}$/ })]),
  }),
});

export const SERVICE_KEY_NAMES = Object.freeze(Object.values(SERVICE_KEYS).flatMap(({ fields }) => fields.map(({ name }) => name)));

/** 바꿀 날을 적어 둘 수 있는 것. 기본 AI 키는 플랫폼 설정(aiApiKey)에 있다 */
export const DATED_SERVICES = Object.freeze([...Object.keys(SERVICE_KEYS), "ai"]);
