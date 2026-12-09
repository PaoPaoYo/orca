import { z } from 'zod'
import { lazyZodSchema } from '../../../../shared/schema/lazy-zod-schema'

const storageKey = 'orca.taskhub.prompts.v1'
const promptSchema = lazyZodSchema(() =>
  z.object({
    plan: z.string().trim().min(1).max(8000),
    review: z.string().trim().min(1).max(8000),
    followup: z.string().trim().min(1).max(8000)
  })
)

export type TaskHubPrompts = z.infer<typeof promptSchema>

export const DEFAULT_TASKHUB_PROMPTS: TaskHubPrompts = {
  plan: '检查当前工作区和实际依赖，先从执行者角度复述这条任务的目标，再给出具体的操作计划。写清目标对象、操作顺序、依赖、失败处理和验证方法。',
  review: '逐条核对交付材料、验收标准和实际验证证据。展示检查结果、缺口以及建议通过或退回的理由。',
  followup: '检查这条待办的最新记录和我的权限，给出具体处理建议与拟提交内容。'
}

export function readTaskHubPrompts(): TaskHubPrompts {
  try {
    const raw = localStorage.getItem(storageKey)
    return raw ? promptSchema.parse(JSON.parse(raw)) : { ...DEFAULT_TASKHUB_PROMPTS }
  } catch {
    return { ...DEFAULT_TASKHUB_PROMPTS }
  }
}

export function saveTaskHubPrompts(prompts: TaskHubPrompts): boolean {
  try {
    localStorage.setItem(storageKey, JSON.stringify(promptSchema.parse(prompts)))
    return true
  } catch {
    return false
  }
}
