import { z } from "zod";

export const speechVoices = [
  "asteria",
  "luna",
  "athena",
  "hera",
  "arcas",
  "orion",
  "orpheus",
  "zeus",
] as const;
export const speechVoiceSchema = z.enum(speechVoices);
export const speechTextLimit = 1000;
