// The dashboard response, rather than the URL or stored selection, defines the allowed IDs.
export function resolveUnitScope(units, requestedId, storedScope) {
  const valid = units.filter((unit) => Number.isSafeInteger(unit.id) && unit.id > 0);
  const urlId = requestedId == null || requestedId === "" ? null : Number(requestedId);
  const storedId = /^unit:(\d+)$/.exec(storedScope ?? "")?.[1];
  const chosen = valid.find((unit) => unit.id === urlId)
    ?? valid.find((unit) => unit.id === Number(storedId))
    ?? valid[0];
  return chosen ? { id: chosen.id, label: chosen.name, value: `unit:${chosen.id}` } : null;
}
