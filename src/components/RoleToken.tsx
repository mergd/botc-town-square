import { useEffect, useState } from "react";
import { roleArtSrc } from "@/lib/roleArt";
import { ROLES } from "@/engine/roles";
import type { RoleId } from "@/engine/types";

export function RoleToken({
  role,
  size = "md",
  label,
}: {
  role: RoleId;
  size?: "sm" | "md" | "lg";
  label?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [role]);
  const def = ROLES[role];
  const name = label ?? def.name;
  const initials = name
    .split(/[\s'-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <span className={`role-token role-token-${size} is-type-${def.type}`} title={name}>
      {!failed ? (
        <img src={roleArtSrc(role)} alt={name} onError={() => setFailed(true)} />
      ) : (
        <span className="role-token-fallback">{initials || name.slice(0, 2).toUpperCase()}</span>
      )}
    </span>
  );
}
