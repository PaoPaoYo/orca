import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { writeOwnerOnlyFileDurable } from '../filesystem/owner-only-durable-file-write'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'

export const TASKHUB_REFRESH_FILE = 'taskhub-refresh.json'

export async function publishTaskHubRefresh(): Promise<{ revision: string }> {
  const revision = randomUUID()
  await writeOwnerOnlyFileDurable(join(getCanonicalUserDataPath(), TASKHUB_REFRESH_FILE), revision)
  return { revision }
}
