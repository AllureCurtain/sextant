export function pnpmCommand(
  args: string[],
  options?: { platform?: string; entry?: string },
): { executable: string; args: string[] };
