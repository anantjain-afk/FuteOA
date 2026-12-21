// Finds labelled values ("Label: value.") that differ between two briefs but appear in none of the AI's changes.
// This uses no AI, so it catches what the model leaves out, including fields added or removed.
function labelledFields(text) {
  const fields = new Map();
  for (const part of text.split(/\r?\n|\.(?=\s|$)/)) {
    const match = part.match(/^\s*([^:]{1,80}):\s*(.+?)\s*$/);
    if (match) fields.set(match[1].trim().toLowerCase(),{field:match[1].trim(),value:match[2]});
  }
  return fields;
}
export function missedChanges(previous,revised,changes) {
  const before = labelledFields(previous), after = labelledFields(revised), missed = [];
  for (const key of new Set([...before.keys(),...after.keys()])) {
    const oldValue = before.get(key)?.value ?? null, newValue = after.get(key)?.value ?? null;
    if (oldValue === newValue) continue;
    const reported = changes.some(c => c.field.trim().toLowerCase() === key ||
      (oldValue?.includes(c.oldValue) && newValue?.includes(c.newValue)));
    if (!reported) missed.push({field:(after.get(key) ?? before.get(key)).field,oldValue,newValue});
  }
  return missed;
}
