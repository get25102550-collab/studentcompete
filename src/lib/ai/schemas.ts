import { z } from "zod";

const line = z.string().min(1).max(400);

export const profileInsightSchema = z.object({
  summary: z.string().min(1).max(600),
  strengths: z.array(line).max(4),
  focus_areas: z.array(line).max(4),
  next_steps: z.array(line).min(1).max(4),
});
export type ProfileInsight = z.infer<typeof profileInsightSchema>;

export const resultExplanationSchema = z.object({
  what_you_can_do: z.string().min(1).max(500),
  what_is_missing: z.string().min(1).max(500),
  next_steps: z.array(line).min(1).max(4),
});
export type ResultExplanation = z.infer<typeof resultExplanationSchema>;

export const matchExplanationSchema = z.object({
  why: z.string().min(1).max(600),
  prepare: z.array(line).max(4),
});
export type MatchExplanation = z.infer<typeof matchExplanationSchema>;

export const pathTipsSchema = z.object({
  tips: z.array(line).min(1).max(5),
});

export const taskBreakdownSchema = z.object({
  tasks: z.array(z.object({ title: z.string().min(2).max(160), detail: z.string().max(400) })).min(1).max(10),
});
export type TaskBreakdown = z.infer<typeof taskBreakdownSchema>;

export const teamExplanationSchema = z.object({ why: z.string().min(1).max(500) });
