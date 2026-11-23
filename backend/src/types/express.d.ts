import type { AuthUser } from "./index";

declare global {
  namespace Express {
    interface Request {
      /** Diisi oleh middleware requireAuth setelah token JWT valid. */
      user?: AuthUser;
    }
  }
}

export {};
