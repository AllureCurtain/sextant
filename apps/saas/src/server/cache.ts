/** Demo data never shares raw keys with internal config or another user. */
export function userCacheKey(userId: string, key: string): string {
  return `user-cache:v1:${encodeURIComponent(userId)}:${key}`;
}
