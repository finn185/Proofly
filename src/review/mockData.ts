import type {
  ActivityEvent,
  ChangeDraft,
  DemoPage,
  Issue,
  Participant,
  ReviewVersion,
} from "./types";

export const PROJECT_NAME = "";

export const PARTICIPANTS: Participant[] = [];

export const VERSIONS: ReviewVersion[] = [
  {
    id: "v1",
    ordinal: 1,
    title: "Version 1.0",
    notes: "Initial version",
    state: "in-review",
    createdBy: "System",
    createdAt: "Today",
    isCurrent: true,
  },
];

export const ISSUES: Issue[] = [];

export const CHANGES: ChangeDraft[] = [];

export const DEMO_PAGES: DemoPage[] = [];

export const ACTIVITY: ActivityEvent[] = [];
