/**
 * 암호화 칸을 뺀 조회가 정말로 그 칸을 빼게 한다.
 *
 * mongoose-encryption은 암호화 칸(evaluation 등)을 _ct 한 칸에 모아 두고, _ct가 읽히면 문서를 만들 때 풀어 원래 칸에 다시 넣는다.
 * 칸 이름만 빼면 _ct는 남으므로, 암호화 칸을 뺀 조회는 _ct·_ac도 함께 빼야 한다. 호출하는 곳마다 외워 쓰게 하지 않고 모델에서 한 번에 정한다.
 */

const isExcluded = (projection, field) => projection[field] === 0 || projection[field] === false;

/**
 * 이 조회가 암호화 칸을 모두 뺐는지. 일부만 뺀 조회는 암호문을 나눌 수 없어 그대로 둔다.
 * @param {Record<string, unknown>|null|undefined} projection
 * @param {string[]} encryptedFields
 */
export const excludesEncryptedFields = (projection, encryptedFields) =>
  Boolean(projection) &&
  encryptedFields.length > 0 &&
  encryptedFields.every((field) => isExcluded(projection, field));

/**
 * mongoose 스키마 플러그인. encrypt 플러그인과 같은 encryptedFields를 준다.
 * @param {import("mongoose").Schema} schema
 * @param {{ encryptedFields: string[] }} options
 */
export const encryptedProjection = (schema, { encryptedFields }) => {
  schema.pre(/^find/, function () {
    if (excludesEncryptedFields(this.projection(), encryptedFields)) {
      // 인증 칸(_ac)은 암호문과 함께 읽거나 함께 빼야 한다(하나만 읽으면 플러그인이 오류를 낸다).
      this.select({ _ct: 0, _ac: 0 });
    }
  });
  // lean() 조회는 문서를 만들지 않아 encrypt 플러그인이 풀지 않는다. 암호문(_ct)만 오고 암호화 칸은 비어,
  // 기록이 있는데 0으로 셌다(#2733 목표의 기록 수). 호출하는 곳마다 lean을 빼라고 외우게 하지 않고 여기서 푼다.
  schema.post(/^find/, function (result) {
    if (!this.mongooseOptions?.().lean) return;
    decryptLeanResult(result, schema.methods.decryptSync);
  });
};

/**
 * lean 결과(하나·배열·null)의 암호문을 풀어 원래 칸에 넣고 _ct·_ac를 뺀다. decrypt는 encrypt 플러그인의 decryptSync.
 * 인증(_ac 확인)은 lean 조회가 원래 하지 않던 것이라 여기서도 하지 않는다.
 */
export const decryptLeanResult = (result, decrypt) => {
  if (typeof decrypt !== "function") return;
  for (const raw of Array.isArray(result) ? result : [result]) {
    if (!raw || typeof raw !== "object" || !raw._ct) continue;
    decrypt.call(raw);
    delete raw._ct;
    delete raw._ac;
  }
};
