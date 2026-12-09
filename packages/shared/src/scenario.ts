export const SCENARIOS = ['job-interview', 'restaurant', 'small-talk', 'tech-meeting'] as const;
export type Scenario = (typeof SCENARIOS)[number];

export const LEVELS = ['A2', 'B1', 'C1'] as const;
export type Level = (typeof LEVELS)[number];
