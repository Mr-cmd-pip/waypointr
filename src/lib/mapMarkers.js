/** Group map markers whose projected icon boxes overlap. Coordinates are screen
 * pixels; the canonical geographic positions are never changed. */
export function groupScreenMarkers(items, radius = 30) {
  const parent = items.map((_, index) => index);
  const find = (index) => {
    if (parent[index] !== index) parent[index] = find(parent[index]);
    return parent[index];
  };
  const join = (a, b) => {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA !== rootB) parent[rootB] = rootA;
  };
  const cellSize = Math.max(1, radius);
  const grid = new Map();
  items.forEach((item, index) => {
    const cellX = Math.floor(item.point.x / cellSize);
    const cellY = Math.floor(item.point.y / cellSize);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (const other of grid.get(`${cellX + dx}:${cellY + dy}`) || []) {
          const point = items[other].point;
          if (Math.abs(point.x - item.point.x) < radius && Math.abs(point.y - item.point.y) < radius) join(index, other);
        }
      }
    }
    const key = `${cellX}:${cellY}`;
    grid.set(key, [...(grid.get(key) || []), index]);
  });

  const groups = new Map();
  items.forEach((item, index) => {
    const root = find(index);
    groups.set(root, [...(groups.get(root) || []), item]);
  });
  return [...groups.values()].map((group) => group.sort((a, b) => b.priority - a.priority || String(a.id).localeCompare(String(b.id))));
}
