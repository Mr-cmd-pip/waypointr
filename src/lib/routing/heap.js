/** Indexed binary min-heap keyed by a numeric priority; each node is stored once. */
export class MinHeap {
  /** @param {number} capacity Maximum numeric node id plus one. */
  constructor(capacity = 0) {
    /** @type {number[]} */ this.keys = [];
    /** @type {number[]} */ this.vals = [];
    this.positions = capacity ? new Int32Array(capacity).fill(-1) : null;
  }
  get size() {
    return this.keys.length;
  }
  /** Insert a node or decrease its existing key. Returns true only on insertion. @param {number} val @param {number} key */
  set(val, key) {
    const k = this.keys, v = this.vals;
    const positions = this.positions;
    if (positions && val < positions.length && positions[val] >= 0) {
      let i = positions[val];
      if (key >= k[i]) return false;
      k[i] = key;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (k[p] <= key) break;
        k[i] = k[p]; v[i] = v[p];
        if (positions) positions[v[i]] = i;
        i = p;
      }
      k[i] = key; v[i] = val;
      if (positions && val < positions.length) positions[val] = i;
      return false;
    }
    let i = k.length;
    k.push(key);
    v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p];
      if (positions && v[i] < positions.length) positions[v[i]] = i;
      i = p;
    }
    k[i] = key; v[i] = val;
    if (positions && val < positions.length) positions[val] = i;
    return true;
  }
  /** Compatibility alias. @param {number} val @param {number} key */
  push(val, key) { return this.set(val, key); }
  /** @returns {{val:number, key:number}|undefined} */
  pop() {
    const k = this.keys, v = this.vals;
    if (!k.length) return undefined;
    const top = { val: v[0], key: k[0] };
    const lk = k.pop(), lv = v.pop();
    if (this.positions && top.val < this.positions.length) this.positions[top.val] = -1;
    if (k.length) {
      let i = 0;
      const n = k.length;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i, mk = lk;
        if (l < n && k[l] < mk) { m = l; mk = k[l]; }
        if (r < n && k[r] < mk) { m = r; mk = k[r]; }
        if (m === i) break;
        k[i] = k[m]; v[i] = v[m];
        if (this.positions && v[i] < this.positions.length) this.positions[v[i]] = i;
        i = m;
      }
      k[i] = lk; v[i] = lv;
      if (this.positions && lv < this.positions.length) this.positions[lv] = i;
    }
    return top;
  }
}
