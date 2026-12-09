import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { durableWriteTempPath, writeFileDurable } from '../filesystem/durable-file-write'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'

export const TASKHUB_REFRESH_FILE = 'taskhub-refresh.json'

export async function publishTaskHubRefresh(): Promise<{ revision: string }> {
  const revision = randomUUID()
  const file = join(getCanonicalUserDataPath(), TASKHUB_REFRESH_FILE)
  await writeFileDurable(durableWriteTempPath(file), file, revision, 0o600)
  return { revision }
}
