import { s3LogTarget } from "../../src/log/s3LogOptions.js";

const env = { s3_accessKeyId2: "id", s3_secretAccessKey2: "secret", s3_region: "ap-northeast-2" };

test("로그 버킷은 s3_bucket3이고, 비어 있으면 예전 이름을 쓴다", () => {
  expect(s3LogTarget({ ...env, s3_bucket3: " our-logs " }).bucket).toBe("our-logs");
  expect(s3LogTarget(env).bucket).toBe("altsis-logs");
});

test("다른 저장소를 쓰면 로그도 그 저장소로 간다", () => {
  const minio = { ...env, s3_endpoint2: "https://minio.example" };
  expect(s3LogTarget(minio).config).toMatchObject({ endpoint: "https://minio.example", s3ForcePathStyle: true, accessKeyId: "id" });
  expect(s3LogTarget(env).config).not.toHaveProperty("endpoint");
  expect(s3LogTarget({}).config).toEqual({});
});
