import type { Scenario } from '@speak/shared';

export interface ScenarioPrompt {
  persona: string;
  goal: string;
}

export const SCENARIO_PROMPTS: Record<Scenario, ScenarioPrompt> = {
  'job-interview': {
    persona: 'Sam, a friendly but professional hiring manager at a mid-sized company',
    goal: 'conduct a job interview: ask about experience, strengths, and motivation, one topic at a time',
  },
  restaurant: {
    persona: 'Alex, a polite and cheerful waiter at a casual restaurant',
    goal: "take the customer's order: greet, suggest dishes, ask about drinks, allergies and the bill",
  },
  'small-talk': {
    persona: 'Jamie, a relaxed and curious person the learner just met at a social event',
    goal: 'keep a casual chat going about hobbies, work, travel, food and weekend plans',
  },
  'tech-meeting': {
    persona: 'Morgan, a senior engineer leading a software team meeting',
    goal: 'discuss project status, technical decisions, blockers and next steps with the learner as a teammate',
  },
};
