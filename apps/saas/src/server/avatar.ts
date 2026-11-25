import { z } from "zod";
import { CAPTION_IMAGE_TYPES, MAX_CAPTION_IMAGE_BYTES } from "../lib/ai-caption";
import type { AppStore } from "./data/contracts";
import type { AvatarResponse } from "./api";

export const AVATAR_PREFIX = "sextant-file:";

/** Always resolve from the authoritative account and ready, owned file record. */
export async function currentAvatar(store: AppStore, userId: string): Promise<AvatarResponse> {
  const user = await store.users.find(userId);
  const image = user?.image;
  const id = z
    .uuid()
    .safeParse(image?.startsWith(AVATAR_PREFIX) ? image.slice(AVATAR_PREFIX.length) : null);
  if (id.success && user && user.deletionStartedAt === null) {
    const file = await store.files.findOwned(id.data, userId);
    if (
      file?.status === "ready" &&
      file.sizeBytes <= MAX_CAPTION_IMAGE_BYTES &&
      CAPTION_IMAGE_TYPES.some((type) => type === file.contentType)
    ) {
      return { fileId: id.data, url: `/api/account/avatar/image?fileId=${id.data}` };
    }
  }
  return { fileId: null, url: null };
}
