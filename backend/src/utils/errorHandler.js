import { logger } from "../log/logger.js";
import { fail } from "../messages/sentences.js";

const errorHandler = (block) => async (req, res) => {
  try {
    await block(req, res);
  } catch (e) {
    logger.error(e.message);
    fail(res, 500, "serverError");
  }
};

const wrapWithErrorHandler = (obj) => {
  Object.keys(obj).forEach((key) => {
    obj[key] = errorHandler(obj[key]);
  });
  return obj;
};

export { wrapWithErrorHandler };
