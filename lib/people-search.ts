export function peopleSearchTerm(input: string) {
  const query = input.trim().slice(0, 100);
  const handle = query.startsWith("@");
  const name = (handle ? query.slice(1) : query).trim();
  return { query, handle, name, literal: name.replace(/[\\%_]/g, "\\$&") };
}

export function handleRank(username: string, query: string) {
  const name = username.toLowerCase();
  const term = query.toLowerCase();
  if (!term) return 0;
  return name === term ? 2 : name.startsWith(term) ? 1 : 0;
}
