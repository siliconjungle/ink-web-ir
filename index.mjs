import {createHash} from 'node:crypto';

export const FORMAT = 'ink-web-source-v1';
export const DIALECTS = new Set(['javascript', 'typescript', 'jsx', 'tsx', 'html', 'css']);

export class WebDiagnostic extends Error {
  constructor(code, message, location = {}) {
    super(message);
    this.name = 'WebDiagnostic';
    this.code = code;
    this.location = location;
  }
  toJSON() { return {code: this.code, message: this.message, ...this.location}; }
}

// Identity and provenance only. Hashes never assert source correspondence.
export function canonical(value) {
  let remaining = 1_000_000;
  function visit(v, depth) {
    if (--remaining < 0 || depth > 256) throw new WebDiagnostic('ir-budget', 'IR structural budget exceeded');
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return JSON.stringify(v);
    if (typeof v === 'number' && Number.isFinite(v)) return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(x => visit(x, depth + 1)).join(',') + ']';
    if (typeof v !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(v))) {
      throw new WebDiagnostic('ir-value', 'IR requires ordinary finite JSON values');
    }
    return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + visit(v[k], depth + 1)).join(',') + '}';
  }
  return visit(value, 0);
}

export const digest = value => createHash('sha256').update(canonical(value)).digest('hex');
export const sourceDigest = source => createHash('sha256').update(Buffer.from(source, 'utf16le')).digest('hex');

export function createUnit({dialect, source, filename = '<source>', tree, parser, diagnostics = []}) {
  if (!DIALECTS.has(dialect) || typeof source !== 'string' || typeof filename !== 'string') {
    throw new WebDiagnostic('unit-input', 'Unknown dialect or invalid source input');
  }
  if (Buffer.byteLength(source, 'utf16le') > 16_000_000) throw new WebDiagnostic('source-budget', 'Source exceeds 16 MB of UTF-16 code units');
  const payload = {format: FORMAT, dialect, filename, source, source_sha256: sourceDigest(source), parser, tree, diagnostics};
  return {...payload, identity: digest(payload)};
}

export function validateUnit(unit, dialects = DIALECTS) {
  if (!unit || unit.format !== FORMAT || !dialects.has(unit.dialect)) throw new WebDiagnostic('unit-format', 'Unexpected web source IR dialect or format');
  const {identity, ...payload} = unit;
  if (typeof payload.source !== 'string' || sourceDigest(payload.source) !== payload.source_sha256 || digest(payload) !== identity) {
    throw new WebDiagnostic('unit-identity', 'Web source unit was modified without rebuilding its identity');
  }
  return unit;
}

export function concreteText(tree) {
  let remaining = 1_000_000;
  function visit(node, depth) {
    if (--remaining < 0 || depth > 256 || !node || !Array.isArray(node.parts)) throw new WebDiagnostic('syntax-tree', 'Invalid or oversized concrete syntax tree');
    return node.parts.map(p => typeof p === 'string' ? p : visit(p, depth + 1)).join('');
  }
  return visit(tree, 0);
}
