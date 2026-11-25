export type RoadmapStatus = "planned" | "in-progress" | "shipped";
export type RoadmapItem = { id: string; title: string; description: string; status: RoadmapStatus };

/** Sample editorial data. Replace before publishing a product roadmap. */
export const roadmapItems: RoadmapItem[] = [
  {
    id: "saved-views",
    title: "Saved views",
    description: "Example: let customers return to a preferred workspace view.",
    status: "planned",
  },
  {
    id: "onboarding",
    title: "Onboarding checklist",
    description: "Example: guide a new account through its first useful result.",
    status: "in-progress",
  },
  {
    id: "account-preferences",
    title: "Account preferences",
    description: "Example: record a completed product milestone here.",
    status: "shipped",
  },
];
