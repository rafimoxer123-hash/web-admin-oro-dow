import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "res.headers.set-cookie",
      "password",
      "token",
      "verificationCode",
      // Header otorisasi dan kunci payment gateway bila sampai ikut objek yang dicatat (mis. galat dari klien HTTP)
      "authorization",
      "Authorization",
      "headers.authorization",
      "headers.Authorization",
      "*.headers.authorization",
      "*.headers.Authorization",
      "*.*.headers.authorization",
      "*.*.headers.Authorization",
      "serverKey",
      "*.serverKey",
      "server_key",
      "*.server_key",
      "signature_key",
      "*.signature_key",
      "rawHttpClientData",
      "*.rawHttpClientData",
    ],
    censor: "[REDACTED]",
  },
});
