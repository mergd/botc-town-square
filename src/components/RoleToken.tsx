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
  const name = label ?? ROLES[role].name;
  return (
    <span className={`role-token role-token-${size}`} title={name}>
      {!failed ? (
        <img src={roleArtSrc(role)} alt={name} onError={() => setFailed(true)} />
      ) : (
        <span className="role-token-fallback">{name.slice(0, 2).toUpperCase()}</span>
      )}
    </span>
  );
}
