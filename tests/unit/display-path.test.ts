import { expect, test } from 'vitest'
import { displayHomePath } from '../../src/shared/display-path'

test.each([
  ['/Users/test/Library/data', '/Users/test', 'darwin', '~/Library/data'],
  ['/Users/test', '/Users/test/', 'darwin', '~'],
  ['/Users/test2/data', '/Users/test', 'darwin', '/Users/test2/data'],
  ['/Users/Test/data', '/Users/test', 'darwin', '/Users/Test/data'],
  ['/Volumes/Backup/data', '/Users/test', 'darwin', '/Volumes/Backup/data'],
  ['C:\\Users\\Test\\AppData\\Local', 'C:\\Users\\Test', 'win32', '%USERPROFILE%\\AppData\\Local'],
  ['c:/users/test/Documents', 'C:\\Users\\Test\\', 'win32', '%USERPROFILE%\\Documents'],
  ['C:\\Users\\Test', 'C:\\Users\\Test', 'win32', '%USERPROFILE%'],
  ['C:\\Users\\Test2\\data', 'C:\\Users\\Test', 'win32', 'C:\\Users\\Test2\\data'],
  ['D:\\data', 'C:\\Users\\Test', 'win32', 'D:\\data'],
  ['\\\\server\\users\\Test\\data', '\\\\server\\users\\Test', 'win32', '%USERPROFILE%\\data'],
  ['', '/Users/test', 'darwin', ''],
  ['/tmp/data', undefined, 'darwin', '/tmp/data'],
])('shows %s with the correct home prefix', (path, home, platform, expected) => {
  expect(displayHomePath(path, home, platform)).toBe(expected)
})
