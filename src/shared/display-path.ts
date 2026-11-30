/** Shortens only the current user's home directory for display. */
export function displayHomePath(
  path: string,
  homeDir?: string,
  platform?: string,
): string {
  if (!path || !homeDir) return path
  const windows = platform === 'win32'
  const normalize = (value: string): string => windows ? value.replaceAll('/', '\\') : value
  const home = normalize(homeDir).replace(windows ? /\\+$/ : /\/+$/, '')
  if (!home) return path
  const normalized = normalize(path)
  const comparable = windows ? normalized.toLowerCase() : normalized
  const comparableHome = windows ? home.toLowerCase() : home
  const prefix = windows ? '%USERPROFILE%' : '~'
  if (comparable === comparableHome) return prefix
  if (!comparable.startsWith(`${comparableHome}${windows ? '\\' : '/'}`)) return path
  return `${prefix}${normalized.slice(home.length)}`
}
