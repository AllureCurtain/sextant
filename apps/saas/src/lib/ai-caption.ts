export const CAPTION_STYLES = [
  ["brief", "Brief description"],
  ["detailed", "Detailed description"],
  ["alt-text", "Accessible alt text"],
] as const;
export const CAPTION_STYLE_VALUES = ["brief", "detailed", "alt-text"] as const;
export const MAX_CAPTION_IMAGE_BYTES = 4 * 1024 * 1024;
export const CAPTION_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
