import { expect, it } from 'vitest'
import { taskHubCompanionRoot } from './taskhub-companion'

it('uses only loopback scoped runtime descriptors as the TaskHub companion authority', () => {
  expect(
    taskHubCompanionRoot({ version: 1, url: 'http://127.0.0.1:12687/instance-key' }).href
  ).toBe('http://127.0.0.1:12687/instance-key/')
  for (const url of [
    'https://127.0.0.1:12687/instance-key',
    'http://example.com/instance-key',
    'http://127.0.0.1:12687/instance-key?extra=1',
    'http://secret@127.0.0.1:12687/instance-key',
    'http://127.0.0.1:12687/'
  ]) {
    expect(() => taskHubCompanionRoot({ version: 1, url })).toThrow()
  }
})
