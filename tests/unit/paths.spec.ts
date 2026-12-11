import { homedir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { dataDir } from '../../server/utils/paths'

describe('dataDir', () => {
  const prev = process.env.OBSERVATORY_DATA_DIR
  afterEach(() => {
    if (prev === undefined) delete process.env.OBSERVATORY_DATA_DIR
    else process.env.OBSERVATORY_DATA_DIR = prev
  })

  it('既定はホーム配下。インストール先を差し替えても（brew upgrade しても）消えない場所', () => {
    delete process.env.OBSERVATORY_DATA_DIR
    expect(dataDir()).toBe(join(homedir(), '.agent-observatory'))
  })

  it('OBSERVATORY_DATA_DIR で差し替えられる', () => {
    process.env.OBSERVATORY_DATA_DIR = '/tmp/obs-data'
    expect(dataDir()).toBe('/tmp/obs-data')
  })
})
