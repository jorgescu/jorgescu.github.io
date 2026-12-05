export type Policy = "FP" | "RM" | "EDF";
export type Task = {
  id: string;
  T: number;
  C: number;
  D: number;
  offset: number;
  priority: number;
  jitter?: number[];
  lock?: { at: number; length: number };
};
export type Scenario = {
  version: 1;
  name?: string;
  policy: Policy;
  horizon: number;
  unit: "ticks" | "us";
  protocol?: "plain" | "inherit";
  tasks: Task[];
};
export type Job = {
  id: string;
  seq: number;
  nominal: number;
  release: number;
  deadline: number;
  finish: number;
  start: number;
  executed: number;
  blockedFor: number;
};
export type Event = {
  time: number;
  event: string;
  taskId: string | null;
  seq: number | null;
  reason: string;
};
export type Segment = {
  start: number;
  end: number;
  id: string | null;
  seq: number | null;
};
export type Result = {
  jobs: Job[];
  events: Event[];
  segments: Segment[];
  end: number;
  misses: number;
  preemptions: number;
  busy: number;
  source: "simulation";
};
