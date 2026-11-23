export function databaseProvider(value?: string): "d1" | "postgres";
export function postgresUrl(value: string | undefined, options?: { local?: boolean }): URL;
export function hyperdriveId(value: string | undefined): string;
export function validateHyperdrive(text: string, id: string, migrationUrl: string): void;
export function databaseBinding(config: Record<string, unknown>): {
  provider: "d1" | "postgres";
  binding: Record<string, string>;
};
export function stagingDatabase(env: Record<string, string | undefined>): {
  provider: "d1" | "postgres";
  directory: string;
  prefix: string;
  hyperdriveId?: string;
  migrationUrl?: string;
};
