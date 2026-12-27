interface TreeNode {
  id: string;
  parentId: string | null;
  createdAt: string | Date;
}

const time = (node: TreeNode) => new Date(node.createdAt).getTime();
const byAge = (a: TreeNode, b: TreeNode) => time(a) - time(b) || (a.id < b.id ? -1 : 1);

/** Messages from the first one down to `leafId`. Safe against broken links. */
export function pathTo<T extends TreeNode>(messages: readonly T[], leafId: string | null | undefined): T[] {
  const byId = new Map(messages.map((message) => [message.id, message]));
  const path: T[] = [];
  const seen = new Set<string>();
  let node = leafId ? byId.get(leafId) : undefined;
  while (node && !seen.has(node.id)) {
    seen.add(node.id);
    path.push(node);
    node = node.parentId ? byId.get(node.parentId) : undefined;
  }
  return path.reverse();
}

/** All versions at the same point: edits of a question or retries of an answer. */
export function siblingsOf<T extends TreeNode>(messages: readonly T[], message: TreeNode): T[] {
  return messages.filter((other) => other.parentId === message.parentId).sort(byAge);
}

/** Follows the newest reply at each step, to find where a branch ends. */
export function newestLeafUnder<T extends TreeNode>(messages: readonly T[], id: string): string {
  let current = id;
  const seen = new Set<string>();
  while (!seen.has(current)) {
    seen.add(current);
    const next = messages
      .filter((message) => message.parentId === current)
      .sort(byAge)
      .at(-1);
    if (!next) break;
    current = next.id;
  }
  return current;
}
