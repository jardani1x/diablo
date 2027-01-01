import type { ModelData } from './meshes';

/** Decoder for the sculpt pack written by tools/sculpt/build.ts. */
export function unpack(buf: Uint8Array): Map<string, ModelData> {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0, true) !== 0x47525653) throw new Error('not a sculpt pack');
  const hl = dv.getUint32(4, true);
  const dir = JSON.parse(new TextDecoder().decode(buf.subarray(8, 8 + hl))) as any[];
  let o = 8 + hl;
  const out = new Map<string, ModelData>();
  const d16 = (n: number, stride: number) => {
    const len = n * stride,
      a = new Uint16Array(len),
      lo = o,
      hi = o + len;
    o += len * 2;
    for (let c = 0; c < stride; c++) {
      let p = 0;
      for (let i = 0; i < n; i++) {
        const z = buf[lo + c * n + i] | (buf[hi + c * n + i] << 8);
        p = (p + ((z >>> 1) ^ -(z & 1))) & 0xffff;
        a[i * stride + c] = p;
      }
    }
    return a;
  };
  const d8 = (n: number, stride: number) => {
    const a = new Uint8Array(n * stride),
      at = o;
    o += n * stride;
    for (let c = 0; c < stride; c++) {
      let p = 0;
      for (let i = 0; i < n; i++) {
        p = (p + buf[at + c * n + i]) & 255;
        a[i * stride + c] = p;
      }
    }
    return a;
  };
  for (const m of dir) {
    const n = m.v;
    const index = d16(m.i, 1),
      q = d16(n, 3),
      oc = d8(n, 2),
      col = d8(n, 4),
      par = d8(n, 4),
      kind = d8(n, 1),
      uv = m.uv ? d16(n, 2) : null,
      skinI = m.skin ? d8(n, 4) : null,
      skinW = m.skin ? d8(n, 4) : null,
      shade = m.shade ? d16(m.shade, 1) : null;
    const pos = new Float32Array(n * 3),
      nrm = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = m.min[k] + (q[i * 3 + k] / 65535) * (m.max[k] - m.min[k]);
      let x = ((oc[i * 2] << 24) >> 24) / 127,
        y = ((oc[i * 2 + 1] << 24) >> 24) / 127;
      const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) {
        const t = x;
        x = (1 - Math.abs(y)) * (t >= 0 ? 1 : -1);
        y = (1 - Math.abs(t)) * (y >= 0 ? 1 : -1);
      }
      const l = Math.hypot(x, y, z) || 1;
      nrm[i * 3] = x / l;
      nrm[i * 3 + 1] = y / l;
      nrm[i * 3 + 2] = z / l;
    }
    out.set(m.name, {
      name: m.name,
      vcount: n,
      pos,
      nrm,
      col,
      par,
      kind,
      uv,
      skinI,
      skinW,
      index,
      shade,
      min: m.min,
      max: m.max,
      bones: m.bones,
      sockets: m.sockets,
      meta: m.meta,
    });
  }
  return out;
}
export async function gunzip(data: ArrayBuffer): Promise<Uint8Array> {
  const s = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
