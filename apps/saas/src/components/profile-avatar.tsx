import { UserRound } from "lucide-react";
import { useState } from "react";
import { useAvatar } from "#/lib/api";

export function ProfileAvatar({ large = false }: { large?: boolean }) {
  const { data } = useAvatar();
  const [failed, setFailed] = useState<string>();
  const size = large ? "h-16 w-16" : "h-6 w-6";
  return data?.url && failed !== data.url ? (
    <img
      src={data.url}
      alt={large ? "Profile avatar" : ""}
      className={`${size} rounded-full object-cover`}
      onError={() => setFailed(data.url!)}
    />
  ) : (
    <span
      className={`${size} inline-flex items-center justify-center rounded-full bg-panel-2 text-ink-3`}
    >
      <UserRound aria-hidden="true" className={large ? "h-7 w-7" : "h-4 w-4"} />
      {large && <span className="sr-only">No profile avatar</span>}
    </span>
  );
}
