import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export const errors: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  next,
) => {
  if (res.headersSent) return next(error);
  const status =
    error && typeof error === "object" && "status" in error
      ? error.status
      : undefined;
  const failure =
    error instanceof ApiError
      ? error
      : error instanceof ZodError || status === 400
        ? new ApiError(
            400,
            "INVALID_REQUEST",
            "Check the request fields and JSON format.",
          )
        : status === 413
          ? new ApiError(413, "BODY_TOO_LARGE", "Request body too large.")
          : status === 415
            ? new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Send UTF-8 JSON.")
            : new ApiError(
                500,
                "INTERNAL_ERROR",
                "Unable to complete the request.",
              );
  res
    .status(failure.status)
    .json({ error: { code: failure.code, message: failure.message } });
};
