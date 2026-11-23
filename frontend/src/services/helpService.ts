import { faq } from "@/mocks/help";
import type { Faq } from "@/types";

export const helpService = {
  async getFaq(): Promise<Faq[]> {
    return faq;
  },
};
