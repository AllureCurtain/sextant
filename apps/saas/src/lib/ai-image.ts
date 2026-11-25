export const IMAGE_MODELS = [
  ["schnell", "Flux Schnell"],
  ["klein-4b", "Flux 2 Klein 4B"],
  ["klein-9b", "Flux 2 Klein 9B"],
] as const;
export const IMAGE_MODEL_VALUES = ["schnell", "klein-4b", "klein-9b"] as const;
export const EDIT_STYLES = [
  ["custom", "Custom instruction"],
  ["watercolor", "Watercolor"],
  ["studio", "Studio product photo"],
  ["illustration", "Flat illustration"],
] as const;
export const EDIT_STYLE_VALUES = ["custom", "watercolor", "studio", "illustration"] as const;
export type ImageModel = (typeof IMAGE_MODEL_VALUES)[number];
export type EditStyle = (typeof EDIT_STYLE_VALUES)[number];
