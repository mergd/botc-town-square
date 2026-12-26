import { X } from "@phosphor-icons/react";
import { Button, Dialog } from "@fldr/ui";
import { RoleToken } from "@/components/RoleToken";
import { ROLES, TRAVELLER_IDS } from "@/engine/roles";
import { getScript } from "@/engine/scripts";
import type { RoleId, RoleType, ScriptId } from "@/engine/types";

export function ScriptList({ scriptId }: { scriptId?: ScriptId }) {
  const script = getScript(scriptId);
  const groups: { type: RoleType; ids: RoleId[] }[] = [
    { type: "townsfolk", ids: script.townsfolk },
    { type: "outsider", ids: script.outsiders },
    { type: "minion", ids: script.minions },
    { type: "demon", ids: script.demons },
    { type: "traveller", ids: TRAVELLER_IDS },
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
              <div key={id} className="script-role-row">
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
    <Dialog.Root>
      <Dialog.Trigger
        render={(props) => (
          <button type="button" className="script-sheet-trigger" {...props}>
            {script.name} script
          </button>
        )}
      />
      <Dialog size="lg" className="script-sheet-dialog">
        <div className="script-sheet-dialog-head">
          <Dialog.Title className="script-sheet-dialog-title">{script.name} script</Dialog.Title>
          <Dialog.Close
            aria-label="Close"
            render={(props) => (
              <Button
                {...props}
                variant="ghost"
                shape="square"
                icon={<X size={18} />}
                aria-label="Close"
              />
            )}
          />
        </div>
        <Dialog.Description className="visually-hidden">
          Roles and abilities for the {script.name} script.
        </Dialog.Description>
        <div className="script-sheet-dialog-body">
          <ScriptList scriptId={script.id} />
        </div>
      </Dialog>
    </Dialog.Root>
  );
}
