/** Minimal binary min-heap keyed by a numeric priority. */
export class MinHeap {
  constructor() {
    /** @type {number[]} */ this.keys = [];
    /** @type {number[]} */ this.vals = [];
  }
  get size() {
    return this.keys.length;
  }
  /** @param {number} val @param {number} key */
  push(val, key) {
    const k = this.keys, v = this.vals;
    let i = k.length;
    k.push(key);
    v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p];
      i = p;
    }
    k[i] = key; v[i] = val;
  }
  /** @returns {{val:number, key:number}|undefined} */
  pop() {
    const k = this.keys, v = this.vals;
    if (!k.length) return undefined;
    const top = { val: v[0], key: k[0] };
    const lk = k.pop(), lv = v.pop();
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
        i = m;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
}
