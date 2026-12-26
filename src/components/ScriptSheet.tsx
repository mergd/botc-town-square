import { Collapsible } from "@fldr/ui";
import { RoleToken } from "@/components/RoleToken";
import { ROLES } from "@/engine/roles";
import { getScript } from "@/engine/scripts";
import type { RoleId, RoleType, ScriptId } from "@/engine/types";

export function ScriptList({ scriptId }: { scriptId?: ScriptId }) {
  const script = getScript(scriptId);
  const groups: { type: RoleType; ids: RoleId[] }[] = [
    { type: "townsfolk", ids: script.townsfolk },
    { type: "outsider", ids: script.outsiders },
    { type: "minion", ids: script.minions },
    { type: "demon", ids: script.demons },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="text-xs text-kumo-subtle">{script.tagline}</p>
        <p className="text-xs font-medium text-kumo-default">{script.gameplayTip}</p>
      </div>
      {groups.map((group) => (
        <section key={group.type}>
          <h3 className="mb-2 text-xs uppercase tracking-[0.18em] text-kumo-subtle">{group.type}</h3>
          <div className="flex flex-col gap-2">
            {group.ids.map((id) => (
              <div key={id} className="flex items-start gap-3">
                <RoleToken role={id} size="sm" />
                <div>
                  <div className="font-medium">{ROLES[id].name}</div>
                  <p className="text-sm text-kumo-subtle">{ROLES[id].ability}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function ScriptSheet({ scriptId }: { scriptId?: ScriptId }) {
  const script = getScript(scriptId);
  return (
    <Collapsible.Root className="script-sheet">
      <Collapsible.DefaultTrigger>{script.name} script</Collapsible.DefaultTrigger>
      <Collapsible.DefaultPanel>
        <ScriptList scriptId={script.id} />
      </Collapsible.DefaultPanel>
    </Collapsible.Root>
  );
}
