/** MISUS territorial integrity core: pure functions; no network, IO or LLM. */
export interface ScopeBinding {
  territoryId: string; scheme: string; code: string; catalogVersion: string;
  period: string; from: string; to: string; timeBasis: string;
  entityKey: string; stratum: string; definitionVersion: string; grain: string;
  universe: string; unit: string; sourceRef: string; evidenceRef: string;
  // Produced only by an authorized server adapter after checking original records.
  receiptRef: string;
}
export interface ScopeKey {
  matrix_id: string; variable_id: string; territory_id: string;
  territory_scheme: string; territory_code: string; reference_period: string;
  entity_key: string; stratum_id: string; measure_definition_version: string;
  unit_id: string; grain: string;
}
export interface ScopedCell {
  cell_id: string; matrix_id: string; variable_id: string; entity_id: string;
  period: string; unit: string; stratum: string; value: unknown;
  data_nature: string; epistemic_state: string; revoked?: boolean;
  observation_mask?: number; value_defined_mask?: number; admissibility_mask?: number;
  quarantine_reason?: string | null; system_to?: string | null;
  scopeBinding?: ScopeBinding;
}
export interface ScopeContext { territoryId: string; catalogVersion: string; period: string; from: string; to: string; }
export type ReceiptVerifier = (binding: ScopeBinding, cell: ScopedCell) => boolean;
const present = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const numeric = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const validDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(Date.parse(v)).toISOString().slice(0,10) === v;
const lexical = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
export function logicalKey(s: ScopeKey): string {
  return JSON.stringify([s.matrix_id,s.variable_id,s.territory_scheme,s.territory_id,s.territory_code,s.reference_period,s.entity_key,s.stratum_id,s.measure_definition_version,s.unit_id,s.grain]);
}
export function cellIssue(c: ScopedCell, ctx: ScopeContext, verify: ReceiptVerifier, realOnly = true): string | null {
  const b = c.scopeBinding;
  if (!b || Object.values(b).some(v => !present(v)) || !Object.keys({territoryId:1,scheme:1,code:1,catalogVersion:1,period:1,from:1,to:1,timeBasis:1,entityKey:1,stratum:1,definitionVersion:1,grain:1,universe:1,unit:1,sourceRef:1,evidenceRef:1,receiptRef:1}).every(k => present(b[k as keyof ScopeBinding]))) return 'SCOPE_BINDING_MISSING';
  if (!validDate(b.from) || !validDate(b.to) || b.from > b.to || !validDate(ctx.from) || !validDate(ctx.to) || ctx.from > ctx.to) return 'INVALID_PERIOD';
  if (b.territoryId !== ctx.territoryId || b.catalogVersion !== ctx.catalogVersion) return 'TERRITORY_MISMATCH';
  if (b.period !== ctx.period || c.period !== b.period || b.from !== ctx.from || b.to !== ctx.to) return 'PERIOD_MISMATCH';
  if (c.entity_id !== b.entityKey || c.stratum !== b.stratum || c.unit !== b.unit) return 'CELL_IDENTITY_MISMATCH';
  if (c.revoked || c.quarantine_reason || c.system_to != null || c.admissibility_mask !== 1 || c.value_defined_mask !== 1) return 'INADMISSIBLE_OR_REVOKED';
  if (c.value == null || (typeof c.value === 'number' && !numeric(c.value)) || (typeof c.value !== 'number' && !present(c.value))) return 'VALUE_MISSING';
  if (realOnly && (c.data_nature !== 'REAL' || c.observation_mask !== 1 || c.epistemic_state !== 'OBSERVADO')) return 'NOT_OBSERVED_REAL';
  if (!realOnly && !['REAL','SINTÉTICO'].includes(c.data_nature)) return 'MIXED_OR_UNKNOWN_ORIGIN';
  if (verify(b,c) !== true) return 'RECEIPT_UNVERIFIED';
  return null;
}
export function matchSpec(c: ScopedCell, s: ScopeKey): boolean {
  const b = c.scopeBinding;
  return !!b && c.matrix_id === s.matrix_id && c.variable_id === s.variable_id && b.territoryId === s.territory_id && b.scheme === s.territory_scheme && b.code === s.territory_code && b.period === s.reference_period && b.entityKey === s.entity_key && b.stratum === s.stratum_id && b.definitionVersion === s.measure_definition_version && b.unit === s.unit_id && b.grain === s.grain;
}
/** Does not select the first match or collapse disagreement into a value. */
export function resolveObserved<T extends ScopedCell>(specs: readonly ScopeKey[], pool: readonly T[], ctx: ScopeContext, verify: ReceiptVerifier) {
  const keys = specs.map(logicalKey);
  if (new Set(keys).size !== keys.length) throw new Error('DUPLICATE_SPEC_KEY');
  const admitted: T[] = [];
  const rejected: {cellId:string; reason:string}[] = [];
  const byId = new Map<string, number>();
  for (const c of pool) byId.set(c.cell_id, (byId.get(c.cell_id) ?? 0) + 1);
  for (const c of pool) {
    const reason = (byId.get(c.cell_id) !== 1 ? 'DUPLICATE_CELL_ID' : cellIssue(c,ctx,verify)) ?? (!specs.some(s => matchSpec(c,s)) ? 'OUTSIDE_REQUIRED_SPEC' : null);
    if (reason) rejected.push({cellId:c.cell_id,reason}); else admitted.push(c);
  }
  const rows = specs.map(s => {
    const candidates = admitted.filter(c => matchSpec(c,s));
    return {specKey:logicalKey(s), matrixId:s.matrix_id, variableId:s.variable_id,
      cell:candidates.length === 1 ? candidates[0] : null,
      reason:candidates.length === 0 ? 'NO_VERIFIED_VALUE' : candidates.length > 1 ? 'MULTIPLE_CANDIDATES_RECONCILE' : null,
      candidateIds:candidates.map(c=>c.cell_id).sort(lexical)};
  });
  return {rows,rejected};
}
export interface MeasureContract { id:string; definitionVersion:string; unit:string; universe:string; grain:string; timeBasis:string; period:string; kind:'COUNT'|'RATE'|'STOCK'|'MONETARY'|'PROPORTION'; scale?:number; }
export interface MemberValue { memberId:string; measure:MeasureContract; value:number|null; numerator?:number|null; denominator?:number|null; evidenceRef:string; }
function sameMeasure(a:MeasureContract,b:MeasureContract) {
  return a.id===b.id && a.definitionVersion===b.definitionVersion && a.unit===b.unit && a.universe===b.universe && a.grain===b.grain && a.timeBasis===b.timeBasis && a.period===b.period && a.kind===b.kind && a.scale===b.scale;
}
/** For a set of disjoint, verified children. A witness callback is mandatory.
 * An incomplete set reports coverage and observed subtotal ONLY, never a regional total. */
export function aggregateMembers(expected:readonly string[], rows:readonly MemberValue[], measure:MeasureContract, membershipVerified:(memberId:string)=>boolean, evidenceVerified:(row:MemberValue)=>boolean) {
  const fail = (reason:string, observed=0, subtotal:number|null=null) => ({value:null as number|null, subtotal, observed, expected:expected.length, reason});
  if (!expected.length || new Set(expected).size!==expected.length || expected.some(id=>!present(id)||membershipVerified(id)!==true)) return fail('MEMBERSHIP_UNVERIFIED');
  if (!['COUNT','RATE','PROPORTION'].includes(measure.kind)) return fail('AGGREGATION_NOT_AUTHORIZED');
  if (rows.some(r=>!expected.includes(r.memberId)) || new Set(rows.map(r=>r.memberId)).size!==rows.length) return fail('DUPLICATE_OR_OUTSIDE_MEMBER');
  if (rows.some(r=>!sameMeasure(r.measure,measure)||!present(r.evidenceRef)||evidenceVerified(r)!==true)) return fail('INCOMPARABLE_OR_UNVERIFIED_MEMBER');
  const valid = rows.filter(r=> measure.kind==='COUNT' ? numeric(r.value)&&Number.isSafeInteger(r.value)&&r.value>=0 : numeric(r.numerator)&&numeric(r.denominator)&&r.numerator>=0&&r.denominator>0&&(measure.kind!=='PROPORTION'||r.numerator<=r.denominator));
  if (measure.kind==='COUNT') {
    const subtotal = valid.reduce((n,r)=>n+r.value!,0);
    if (!Number.isSafeInteger(subtotal)) return fail('UNSAFE_INTEGER');
    return valid.length === expected.length ? {value:subtotal,subtotal,observed:valid.length,expected:expected.length,reason:null} : fail('PARTIAL_COVERAGE',valid.length,valid.length?subtotal:null);
  }
  if (!numeric(measure.scale)||measure.scale<=0) return fail('RATE_SCALE_UNVERIFIED');
  if (valid.length!==expected.length) return fail('PARTIAL_COVERAGE',valid.length);
  const n=valid.reduce((a,r)=>a+r.numerator!,0),d=valid.reduce((a,r)=>a+r.denominator!,0);
  const v=measure.scale*n/d;
  return numeric(n)&&numeric(d)&&d>0&&numeric(v) ? {value:v,subtotal:null,observed:valid.length,expected:expected.length,reason:null} : fail('INVALID_AGGREGATE',valid.length);
}
export function compareValues(a:MemberValue,b:MemberValue,verified:(row:MemberValue)=>boolean) {
  if (!sameMeasure(a.measure,b.measure)||verified(a)!==true||verified(b)!==true||!numeric(a.value)||!numeric(b.value)) return {absolute:null,relativePct:null,reason:'COMPARABILITY_NOT_VERIFIED'};
  const absolute=a.value-b.value;
  if (!numeric(absolute)) return {absolute:null,relativePct:null,reason:'NUMERIC_OVERFLOW'};
  const relativePct=b.value>0?100*absolute/b.value:null;
  return {absolute,relativePct:numeric(relativePct)?relativePct:null,reason:null};
}
