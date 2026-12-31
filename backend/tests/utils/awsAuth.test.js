/** S3 자격: 키가 있으면 그 키, 없으면 서버의 IAM 역할. 역할의 자격은 켤 때 받아 두고 계속 새로 받는다. */
const mockRefresh = jest.fn();
const mockMade = jest.fn();
jest.mock("aws-sdk", () => ({
  __esModule: true,
  default: {
    EC2MetadataCredentials: class {
      constructor(options) {
        mockMade(options);
      }
      refreshPromise() {
        return mockRefresh();
      }
    },
  },
}));

const load = () => {
  let module;
  jest.isolateModules(() => {
    module = require("../../src/_s3/awsAuth.js");
  });
  return module;
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test("키가 있으면 그대로 쓰고, 켤 때 아무 일도 하지 않는다", async () => {
  const { awsAuth, startAwsRole, usesAwsRole } = load();
  expect(awsAuth(" id ", " secret ")).toEqual({ accessKeyId: "id", secretAccessKey: "secret" });
  await startAwsRole(jest.fn());
  expect(usesAwsRole()).toBe(false);
  expect(mockMade).not.toHaveBeenCalled();
  expect(jest.getTimerCount()).toBe(0);
});

test("키가 비면 역할 하나를 함께 쓰고, 받지 못해도 멈추지 않고 다시 받는다", async () => {
  const { awsAuth, startAwsRole, usesAwsRole } = load();
  expect(awsAuth("", undefined).credentials).toBe(awsAuth(undefined, "").credentials);
  expect(usesAwsRole()).toBe(true);
  expect(mockMade).toHaveBeenCalledTimes(1);

  const onError = jest.fn();
  mockRefresh.mockRejectedValueOnce(new Error("no role")).mockResolvedValue();
  await startAwsRole(onError);
  expect(onError).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(5 * 60 * 1000);
  expect(mockRefresh).toHaveBeenCalledTimes(2);
  expect(onError).toHaveBeenCalledTimes(1);
});
