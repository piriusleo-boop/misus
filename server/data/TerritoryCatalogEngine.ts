/**
 * MISUS — Versioned Brazilian Territorial Dimension Engine (MISUS-AUTO-DATA-1.0 §05)
 *
 * Guarantees:
 * - Official IBGE codes stored strictly as strings (preserves leading zeros; no integer truncation).
 * - Complete static baseline of Brasil (BR), 5 Grandes Regiões, 27 UFs (including Distrito Federal
 *   distinguished from regular municipalities), plus official capital/reference municipalities and
 *   live pagination-ready sync from IBGE Localidades API (only on explicit user request).
 * - Strict 6↔7 digit IBGE municipality conversion ONLY via official IBGE check-digit / official table
 *   (never naive string guessing for unknown codes).
 * - Conservative aggregation helpers:
 *   - Additive quantities: sum(x_i)
 *   - Rates / ratios: k * sum(N_i) / sum(D_i) — NEVER arithmetic mean of rates without explicit proof
 *   - N:N crosswalk aggregation: validates sum(weights) === 1 within tolerance (1e-6)
 * - NEVER synthesizes official territorial identity, IBGE codes, or vigência (AUTO-06 / AUTO-14).
 */
import type {
  CatalogPage,
  Territory,
  TerritoryCrosswalk,
  TerritoryMembership,
  TerritoryScheme,
  TerritoryType,
} from '../../shared/contracts/misus.ts';

export const TERRITORY_CATALOG_VERSION = 'IBGE-DGC-2024.1';
const BASELINE_VALID_FROM = '2017-01-01';
const IBGE_SOURCE_REF = 'IBGE/Localidades (Divisão Territorial Brasileira)';

interface UfSeed {
  code: string;
  sigla: string;
  name: string;
  regionCode: string;
  capitalCode7: string;
  capitalName: string;
  isDf?: boolean;
}

const REGIOES_SEED: Array<{ code: string; sigla: string; name: string }> = [
  { code: '1', sigla: 'N', name: 'Região Norte' },
  { code: '2', sigla: 'NE', name: 'Região Nordeste' },
  { code: '3', sigla: 'SE', name: 'Região Sudeste' },
  { code: '4', sigla: 'S', name: 'Região Sul' },
  { code: '5', sigla: 'CO', name: 'Região Centro-Oeste' },
];

const UFS_SEED: UfSeed[] = [
  { code: '11', sigla: 'RO', name: 'Rondônia', regionCode: '1', capitalCode7: '1100205', capitalName: 'Porto Velho' },
  { code: '12', sigla: 'AC', name: 'Acre', regionCode: '1', capitalCode7: '1200401', capitalName: 'Rio Branco' },
  { code: '13', sigla: 'AM', name: 'Amazonas', regionCode: '1', capitalCode7: '1302603', capitalName: 'Manaus' },
  { code: '14', sigla: 'RR', name: 'Roraima', regionCode: '1', capitalCode7: '1400100', capitalName: 'Boa Vista' },
  { code: '15', sigla: 'PA', name: 'Pará', regionCode: '1', capitalCode7: '1501402', capitalName: 'Belém' },
  { code: '16', sigla: 'AP', name: 'Amapá', regionCode: '1', capitalCode7: '1600303', capitalName: 'Macapá' },
  { code: '17', sigla: 'TO', name: 'Tocantins', regionCode: '1', capitalCode7: '1721000', capitalName: 'Palmas' },
  { code: '21', sigla: 'MA', name: 'Maranhão', regionCode: '2', capitalCode7: '2111300', capitalName: 'São Luís' },
  { code: '22', sigla: 'PI', name: 'Piauí', regionCode: '2', capitalCode7: '2211001', capitalName: 'Teresina' },
  { code: '23', sigla: 'CE', name: 'Ceará', regionCode: '2', capitalCode7: '2304400', capitalName: 'Fortaleza' },
  { code: '24', sigla: 'RN', name: 'Rio Grande do Norte', regionCode: '2', capitalCode7: '2408102', capitalName: 'Natal' },
  { code: '25', sigla: 'PB', name: 'Paraíba', regionCode: '2', capitalCode7: '2507507', capitalName: 'João Pessoa' },
  { code: '26', sigla: 'PE', name: 'Pernambuco', regionCode: '2', capitalCode7: '2611606', capitalName: 'Recife' },
  { code: '27', sigla: 'AL', name: 'Alagoas', regionCode: '2', capitalCode7: '2704302', capitalName: 'Maceió' },
  { code: '28', sigla: 'SE', name: 'Sergipe', regionCode: '2', capitalCode7: '2800308', capitalName: 'Aracaju' },
  { code: '29', sigla: 'BA', name: 'Bahia', regionCode: '2', capitalCode7: '2927408', capitalName: 'Salvador' },
  { code: '31', sigla: 'MG', name: 'Minas Gerais', regionCode: '3', capitalCode7: '3106200', capitalName: 'Belo Horizonte' },
  { code: '32', sigla: 'ES', name: 'Espírito Santo', regionCode: '3', capitalCode7: '3205309', capitalName: 'Vitória' },
  { code: '33', sigla: 'RJ', name: 'Rio de Janeiro', regionCode: '3', capitalCode7: '3304557', capitalName: 'Rio de Janeiro' },
  { code: '35', sigla: 'SP', name: 'São Paulo', regionCode: '3', capitalCode7: '3550308', capitalName: 'São Paulo' },
  { code: '41', sigla: 'PR', name: 'Paraná', regionCode: '4', capitalCode7: '4106902', capitalName: 'Curitiba' },
  { code: '42', sigla: 'SC', name: 'Santa Catarina', regionCode: '4', capitalCode7: '4205407', capitalName: 'Florianópolis' },
  { code: '43', sigla: 'RS', name: 'Rio Grande do Sul', regionCode: '4', capitalCode7: '4314902', capitalName: 'Porto Alegre' },
  { code: '50', sigla: 'MS', name: 'Mato Grosso do Sul', regionCode: '5', capitalCode7: '5002704', capitalName: 'Campo Grande' },
  { code: '51', sigla: 'MT', name: 'Mato Grosso', regionCode: '5', capitalCode7: '5103403', capitalName: 'Cuiabá' },
  { code: '52', sigla: 'GO', name: 'Goiás', regionCode: '5', capitalCode7: '5208707', capitalName: 'Goiânia' },
  { code: '53', sigla: 'DF', name: 'Distrito Federal', regionCode: '5', capitalCode7: '5300108', capitalName: 'Brasília', isDf: true },
];

/**
 * Official IBGE modulo-10 check digit calculation for 6-digit -> 7-digit municipality codes.
 * Reference: IBGE DGC / DATASUS compatibility standard (weights 1,2,1,2,1,2; sum of digits).
 */
export function computeIbgeCheckDigit(code6: string): string | null {
  if (!/^\d{6}$/.test(code6)) return null;
  const weights = [1, 2, 1, 2, 1, 2];
  let sum = 0;
  for (let i = 0; i < 6; i++) {
    const prod = Number(code6[i]) * weights[i];
    sum += prod >= 10 ? Math.floor(prod / 10) + (prod % 10) : prod;
  }
  const mod = sum % 10;
  const dv = mod === 0 ? 0 : 10 - mod;
  return String(dv);
}

export function isValidIbgeMun7(code7: string): boolean {
  if (!/^\d{7}$/.test(code7)) return false;
  const expected = computeIbgeCheckDigit(code7.slice(0, 6));
  return expected !== null && code7[6] === expected;
}

function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export class TerritoryCatalogEngine {
  private territories = new Map<string, Territory>();
  private memberships = new Map<string, TerritoryMembership>();
  private crosswalks = new Map<string, TerritoryCrosswalk>();
  private byCode7 = new Map<string, Territory>();
  private byCnesCode7 = new Map<string, Territory>();
  private byCode6 = new Map<string, Territory>();
  private verifiedCompleteParentIds = new Set<string>();
  private liveSyncedMunicipalitiesCount = 0;
  private liveSyncedHealthRegionsCount = 0;
  private liveSyncedEstablishmentsCount = 0;
  private lastSyncedAt: string | null = null;

  constructor() {
    this.seedOfficialBaseline();
  }

  private addTerritory(t: Territory): void {
    this.territories.set(t.territory_id, t);
    if (t.scheme === 'IBGE_MUN7' && /^\d{7}$/.test(t.official_code)) {
      this.byCode7.set(t.official_code, t);
      if (t.code_ibge6 && /^\d{6}$/.test(t.code_ibge6)) {
        this.byCode6.set(t.code_ibge6, t);
      }
    } else if (t.scheme === 'CNES_ESTAB' && /^\d{7}$/.test(t.official_code)) {
      this.byCnesCode7.set(t.official_code, t);
    }
  }

  private addMembership(m: TerritoryMembership): void {
    this.memberships.set(m.membership_id, m);
  }

  private addCrosswalk(c: TerritoryCrosswalk): void {
    this.crosswalks.set(c.crosswalk_id, c);
  }

  private seedOfficialBaseline(): void {
    // 1. Brasil
    this.addTerritory({
      territory_id: 'BR',
      scheme: 'IBGE_BR',
      type: 'BRASIL',
      official_code: '0',
      code_ibge6: null,
      name: 'Brasil',
      short_name: 'BR',
      uf_sigla: null,
      uf_code: null,
      parent_id: null,
      valid_from: BASELINE_VALID_FROM,
      valid_to: null,
      catalog_version: TERRITORY_CATALOG_VERSION,
      source_ref: IBGE_SOURCE_REF,
      selectable_in_ui: true,
    });

    // 2. 5 Grandes Regiões
    for (const reg of REGIOES_SEED) {
      const id = `REG-${reg.code}`;
      this.addTerritory({
        territory_id: id,
        scheme: 'IBGE_REGIAO',
        type: 'GRANDE_REGIAO',
        official_code: reg.code,
        code_ibge6: null,
        name: reg.name,
        short_name: reg.sigla,
        uf_sigla: null,
        uf_code: null,
        parent_id: 'BR',
        valid_from: BASELINE_VALID_FROM,
        valid_to: null,
        catalog_version: TERRITORY_CATALOG_VERSION,
        source_ref: IBGE_SOURCE_REF,
        selectable_in_ui: true,
      });
      this.addMembership({
        membership_id: `MEM-${id}-BR`,
        child_territory_id: id,
        parent_territory_id: 'BR',
        relation_type: 'CONTAINED_IN',
        valid_from: BASELINE_VALID_FROM,
        valid_to: null,
        weight: 1,
        source_ref: IBGE_SOURCE_REF,
      });
    }

    // 3. 27 UFs (with DF explicitly marked DISTRITO_FEDERAL) + 27 Capitals (official IBGE 7-digit codes)
    for (const uf of UFS_SEED) {
      const ufId = `UF-${uf.code}`;
      const parentReg = `REG-${uf.regionCode}`;
      this.addTerritory({
        territory_id: ufId,
        scheme: 'IBGE_UF',
        type: uf.isDf ? 'DISTRITO_FEDERAL' : 'UF',
        official_code: uf.code,
        code_ibge6: null,
        name: `${uf.name} (${uf.sigla})`,
        short_name: uf.sigla,
        uf_sigla: uf.sigla,
        uf_code: uf.code,
        parent_id: parentReg,
        valid_from: BASELINE_VALID_FROM,
        valid_to: null,
        catalog_version: TERRITORY_CATALOG_VERSION,
        source_ref: IBGE_SOURCE_REF,
        is_df_administrative: Boolean(uf.isDf),
        selectable_in_ui: true,
      });
      this.addMembership({
        membership_id: `MEM-${ufId}-${parentReg}`,
        child_territory_id: ufId,
        parent_territory_id: parentReg,
        relation_type: 'CONTAINED_IN',
        valid_from: BASELINE_VALID_FROM,
        valid_to: null,
        weight: 1,
        source_ref: IBGE_SOURCE_REF,
      });

      const munId = `MUN-${uf.capitalCode7}`;
      const code6 = uf.capitalCode7.slice(0, 6);
      this.addTerritory({
        territory_id: munId,
        scheme: 'IBGE_MUN7',
        type: uf.isDf ? 'DISTRITO_FEDERAL' : 'MUNICIPIO',
        official_code: uf.capitalCode7,
        code_ibge6: code6,
        name: `${uf.capitalName} (${uf.sigla})`,
        short_name: uf.capitalName,
        uf_sigla: uf.sigla,
        uf_code: uf.code,
        parent_id: ufId,
        valid_from: BASELINE_VALID_FROM,
        valid_to: null,
        catalog_version: TERRITORY_CATALOG_VERSION,
        source_ref: IBGE_SOURCE_REF,
        is_df_administrative: Boolean(uf.isDf),
        selectable_in_ui: true,
      });
      this.addMembership({
        membership_id: `MEM-${munId}-${ufId}`,
        child_territory_id: munId,
        parent_territory_id: ufId,
        relation_type: 'CONTAINED_IN',
        valid_from: BASELINE_VALID_FROM,
        valid_to: null,
        weight: 1,
        source_ref: IBGE_SOURCE_REF,
      });
      this.addCrosswalk({
        crosswalk_id: `CW-${code6}-TO-${uf.capitalCode7}`,
        from_territory_id: `MUN6-${code6}`,
        to_territory_id: munId,
        from_scheme: 'IBGE_MUN6',
        to_scheme: 'IBGE_MUN7',
        weight: 1,
        valid_from: BASELINE_VALID_FROM,
        valid_to: null,
        source_ref: IBGE_SOURCE_REF,
        method_note: 'Correspondência oficial IBGE 6 dígitos (DATASUS) ↔ 7 dígitos (IBGE/SICONFI).',
      });
    }
    // Brasil -> 5 Grandes Regiões -> 27 UFs and DF -> MUN-5300108 are complete in baseline
    this.verifiedCompleteParentIds.add('BR');
    for (const reg of REGIOES_SEED) {
      this.verifiedCompleteParentIds.add(`REG-${reg.code}`);
    }
    this.verifiedCompleteParentIds.add('UF-53');
  }

  /**
   * Ingests verified municipalities returned by IBGE Localidades API (/api/v1/localidades/municipios).
   * Preserves all codes as exact strings and registers immediate/intermediate regions when present.
   */
  public ingestIbgeMunicipalitiesPayload(
    items: Array<{
      id: number | string;
      nome: string;
      microrregiao?: {
        mesorregiao?: { UF?: { id: number | string; sigla: string; nome: string } };
      };
      'regiao-imediata'?: {
        id: number | string;
        nome: string;
        'regiao-intermediaria'?: {
          id: number | string;
          nome: string;
          UF?: { id: number | string; sigla: string; nome: string };
        };
      };
    }>,
    sourceRef = 'IBGE API Localidades /api/v1/localidades/municipios',
  ): { ingestedMunicipalities: number; ingestedImmediateRegions: number; ingestedIntermediateRegions: number } {
    let muns = 0;
    let imed = 0;
    let inter = 0;

    for (const raw of items) {
      const code7 = String(raw.id ?? '').trim().padStart(7, '0');
      if (!/^\d{7}$/.test(code7) || !raw.nome) continue;

      const ufObj =
        raw['regiao-imediata']?.['regiao-intermediaria']?.UF ??
        raw.microrregiao?.mesorregiao?.UF ??
        null;
      const ufCode = ufObj ? String(ufObj.id).padStart(2, '0') : code7.slice(0, 2);
      const ufSigla = ufObj?.sigla ?? this.territories.get(`UF-${ufCode}`)?.uf_sigla ?? null;
      const ufId = `UF-${ufCode}`;
      const isDf = ufCode === '53';
      const code6 = code7.slice(0, 6);
      const munId = `MUN-${code7}`;

      this.addTerritory({
        territory_id: munId,
        scheme: 'IBGE_MUN7',
        type: isDf ? 'DISTRITO_FEDERAL' : 'MUNICIPIO',
        official_code: code7,
        code_ibge6: code6,
        name: ufSigla ? `${raw.nome} (${ufSigla})` : raw.nome,
        short_name: raw.nome,
        uf_sigla: ufSigla,
        uf_code: ufCode,
        parent_id: ufId,
        valid_from: BASELINE_VALID_FROM,
        valid_to: null,
        catalog_version: TERRITORY_CATALOG_VERSION,
        source_ref: sourceRef,
        is_df_administrative: isDf,
        selectable_in_ui: true,
      });
      this.addMembership({
        membership_id: `MEM-${munId}-${ufId}`,
        child_territory_id: munId,
        parent_territory_id: ufId,
        relation_type: 'CONTAINED_IN',
        valid_from: BASELINE_VALID_FROM,
        valid_to: null,
        weight: 1,
        source_ref: sourceRef,
      });
      this.addCrosswalk({
        crosswalk_id: `CW-${code6}-TO-${code7}`,
        from_territory_id: `MUN6-${code6}`,
        to_territory_id: munId,
        from_scheme: 'IBGE_MUN6',
        to_scheme: 'IBGE_MUN7',
        weight: 1,
        valid_from: BASELINE_VALID_FROM,
        valid_to: null,
        source_ref: sourceRef,
        method_note: 'Correspondência oficial IBGE 6 dígitos ↔ 7 dígitos.',
      });
      muns++;

      const regInter = raw['regiao-imediata']?.['regiao-intermediaria'];
      if (regInter?.id && regInter?.nome) {
        const interCode = String(regInter.id).trim();
        const interId = `RGINT-${interCode}`;
        if (!this.territories.has(interId)) {
          this.addTerritory({
            territory_id: interId,
            scheme: 'IBGE_RG_INTERMEDIARIA',
            type: 'REGIAO_INTERMEDIARIA',
            official_code: interCode,
            code_ibge6: null,
            name: ufSigla ? `RG Intermediária ${regInter.nome} (${ufSigla})` : `RG Intermediária ${regInter.nome}`,
            short_name: regInter.nome,
            uf_sigla: ufSigla,
            uf_code: ufCode,
            parent_id: ufId,
            valid_from: BASELINE_VALID_FROM,
            valid_to: null,
            catalog_version: TERRITORY_CATALOG_VERSION,
            source_ref: sourceRef,
            selectable_in_ui: true,
          });
          inter++;
        }
      }

      const regImed = raw['regiao-imediata'];
      if (regImed?.id && regImed?.nome) {
        const imedCode = String(regImed.id).trim();
        const imedId = `RGIME-${imedCode}`;
        const parentInterId = regInter?.id ? `RGINT-${String(regInter.id).trim()}` : ufId;
        if (!this.territories.has(imedId)) {
          this.addTerritory({
            territory_id: imedId,
            scheme: 'IBGE_RG_IMEDIATA',
            type: 'REGIAO_IMEDIATA',
            official_code: imedCode,
            code_ibge6: null,
            name: ufSigla ? `RG Imediata ${regImed.nome} (${ufSigla})` : `RG Imediata ${regImed.nome}`,
            short_name: regImed.nome,
            uf_sigla: ufSigla,
            uf_code: ufCode,
            parent_id: parentInterId,
            valid_from: BASELINE_VALID_FROM,
            valid_to: null,
            catalog_version: TERRITORY_CATALOG_VERSION,
            source_ref: sourceRef,
            selectable_in_ui: true,
          });
          imed++;
        }
        this.addMembership({
          membership_id: `MEM-${munId}-${imedId}`,
          child_territory_id: munId,
          parent_territory_id: imedId,
          relation_type: 'IMMEDIATE_REGION_MEMBER',
          valid_from: BASELINE_VALID_FROM,
          valid_to: null,
          weight: 1,
          source_ref: sourceRef,
        });
      }
    }

    this.liveSyncedMunicipalitiesCount = Math.max(this.liveSyncedMunicipalitiesCount, muns);
    this.lastSyncedAt = new Date().toISOString();
    return { ingestedMunicipalities: muns, ingestedImmediateRegions: imed, ingestedIntermediateRegions: inter };
  }

  /**
   * Ingests official SUS Macrorregiões / Regiões de Saúde returned by DEMAS / OpenDataSUS.
   * Uses composite IDs (MACROSUS-<ufCode>-<code> / CIR-<ufCode>-<code>) when UF is present to prevent
   * cross-UF collisions, and NEVER fabricates municipal memberships or unobserved valid_from dates (§05.2).
   */
  public ingestSusHealthRegionsPayload(
    items: Array<{
      codigo_macrorregiao_saude?: string | number;
      nome_macrorregiao_saude?: string;
      codigo_regiao_saude?: string | number;
      nome_regiao_saude?: string;
      codigo_uf?: string | number;
      sigla_uf?: string;
      codigo_municipio?: string | number;
      co_municipio_ibge?: string | number;
      valid_from?: string;
      valid_to?: string | null;
    }>,
    sourceRef = 'DEMAS/OpenDataSUS Macrorregiões e Regiões de Saúde',
  ): { ingestedCount: number; membershipsIngested: number } {
    let count = 0;
    let membershipsIngested = 0;
    for (const item of items) {
      const ufCode = item.codigo_uf ? String(item.codigo_uf).padStart(2, '0') : null;
      const ufSigla = item.sigla_uf ?? (ufCode ? this.territories.get(`UF-${ufCode}`)?.uf_sigla ?? null : null);
      const parentId = ufCode ? `UF-${ufCode}` : 'BR';
      const observedValidFrom = typeof item.valid_from === 'string' && item.valid_from.trim() ? item.valid_from.trim() : '';
      const observedValidTo = item.valid_to ?? null;

      let macroId: string | null = null;
      if (item.codigo_macrorregiao_saude && item.nome_macrorregiao_saude) {
        const code = String(item.codigo_macrorregiao_saude).trim();
        macroId = ufCode ? `MACROSUS-${ufCode}-${code}` : `MACROSUS-${code}`;
        if (!this.territories.has(macroId)) {
          this.addTerritory({
            territory_id: macroId,
            scheme: 'MS_MACRORREGIAO',
            type: 'MACRORREGIAO_SAUDE',
            official_code: code,
            code_ibge6: null,
            name: ufSigla
              ? `Macrorregião de Saúde ${item.nome_macrorregiao_saude} (${ufSigla})`
              : `Macrorregião de Saúde ${item.nome_macrorregiao_saude}`,
            short_name: item.nome_macrorregiao_saude,
            uf_sigla: ufSigla,
            uf_code: ufCode,
            parent_id: parentId,
            valid_from: observedValidFrom,
            valid_to: observedValidTo,
            catalog_version: TERRITORY_CATALOG_VERSION,
            source_ref: sourceRef,
            selectable_in_ui: true,
          });
          count++;
        }
      }

      let cirId: string | null = null;
      if (item.codigo_regiao_saude && item.nome_regiao_saude) {
        const code = String(item.codigo_regiao_saude).trim();
        cirId = ufCode ? `CIR-${ufCode}-${code}` : `CIR-${code}`;
        if (!this.territories.has(cirId)) {
          this.addTerritory({
            territory_id: cirId,
            scheme: 'MS_CIR',
            type: 'REGIAO_SAUDE',
            official_code: code,
            code_ibge6: null,
            name: ufSigla
              ? `Região de Saúde ${item.nome_regiao_saude} (${ufSigla})`
              : `Região de Saúde ${item.nome_regiao_saude}`,
            short_name: item.nome_regiao_saude,
            uf_sigla: ufSigla,
            uf_code: ufCode,
            parent_id: macroId ?? parentId,
            valid_from: observedValidFrom,
            valid_to: observedValidTo,
            catalog_version: TERRITORY_CATALOG_VERSION,
            source_ref: sourceRef,
            selectable_in_ui: true,
          });
          count++;
        }
      }

      // Only register municipal membership if the official item explicitly carries a verified municipality code
      const rawMunCode = String(item.codigo_municipio ?? item.co_municipio_ibge ?? '').trim();
      if (rawMunCode) {
        const munTerritory =
          (/^\d{7}$/.test(rawMunCode) ? this.byCode7.get(rawMunCode) : null) ??
          (/^\d{6}$/.test(rawMunCode) ? this.byCode6.get(rawMunCode) : null) ??
          null;
        if (munTerritory && observedValidFrom) {
          if (cirId) {
            this.addMembership({
              membership_id: `MEM-${munTerritory.territory_id}-${cirId}`,
              child_territory_id: munTerritory.territory_id,
              parent_territory_id: cirId,
              relation_type: 'HEALTH_REGION_MEMBER',
              valid_from: observedValidFrom,
              valid_to: observedValidTo,
              weight: 1,
              source_ref: sourceRef,
            });
            membershipsIngested++;
          }
          if (macroId) {
            this.addMembership({
              membership_id: `MEM-${munTerritory.territory_id}-${macroId}`,
              child_territory_id: munTerritory.territory_id,
              parent_territory_id: macroId,
              relation_type: 'MACRO_REGION_MEMBER',
              valid_from: observedValidFrom,
              valid_to: observedValidTo,
              weight: 1,
              source_ref: sourceRef,
            });
            membershipsIngested++;
          }
        }
      }
    }
    this.liveSyncedHealthRegionsCount += count;
    if (count > 0 || membershipsIngested > 0) this.lastSyncedAt = new Date().toISOString();
    return { ingestedCount: count, membershipsIngested };
  }

  /**
   * Registers verified CNES health establishments from official CNES records (§05.1).
   * Never fabricates CNES codes or parent municipalities.
   */
  public ingestVerifiedCnesEstablishments(
    items: Array<{
      codigo_cnes: string | number;
      nome_fantasia?: string;
      no_fantasia?: string;
      razao_social?: string;
      codigo_municipio?: string | number;
      co_municipio_gestor?: string | number;
      codigo_uf?: string | number;
      sigla_uf?: string;
      valid_from?: string;
      valid_to?: string | null;
    }>,
    sourceRef = 'DEMAS/OpenDataSUS CNES Estabelecimentos',
  ): { ingestedEstablishments: number } {
    let ingested = 0;
    for (const item of items) {
      const cnesCode = String(item.codigo_cnes ?? '').trim().padStart(7, '0');
      if (!/^\d{7}$/.test(cnesCode)) continue;
      const name = String(item.nome_fantasia ?? item.no_fantasia ?? item.razao_social ?? '').trim();
      if (!name) continue;

      const rawMun = String(item.codigo_municipio ?? item.co_municipio_gestor ?? '').trim();
      const parentMun =
        (/^\d{7}$/.test(rawMun) ? this.byCode7.get(rawMun) : null) ??
        (/^\d{6}$/.test(rawMun) ? this.byCode6.get(rawMun) : null) ??
        null;

      const ufCode =
        parentMun?.uf_code ??
        (item.codigo_uf ? String(item.codigo_uf).padStart(2, '0') : /^\d{6,7}$/.test(rawMun) ? rawMun.slice(0, 2) : null);
      const ufSigla =
        parentMun?.uf_sigla ??
        item.sigla_uf ??
        (ufCode ? this.territories.get(`UF-${ufCode}`)?.uf_sigla ?? null : null);
      const parentId = parentMun?.territory_id ?? (ufCode ? `UF-${ufCode}` : null);
      const validFrom = typeof item.valid_from === 'string' && item.valid_from.trim() ? item.valid_from.trim() : '';
      const estabId = `CNES-${cnesCode}`;

      this.addTerritory({
        territory_id: estabId,
        scheme: 'CNES_ESTAB',
        type: 'ESTABELECIMENTO',
        official_code: cnesCode,
        code_ibge6: parentMun?.code_ibge6 ?? null,
        name: ufSigla ? `${name} (CNES ${cnesCode} · ${ufSigla})` : `${name} (CNES ${cnesCode})`,
        short_name: name,
        uf_sigla: ufSigla,
        uf_code: ufCode,
        parent_id: parentId,
        valid_from: validFrom,
        valid_to: item.valid_to ?? null,
        catalog_version: TERRITORY_CATALOG_VERSION,
        source_ref: sourceRef,
        selectable_in_ui: true,
      });

      if (parentMun && validFrom) {
        this.addMembership({
          membership_id: `MEM-${estabId}-${parentMun.territory_id}`,
          child_territory_id: estabId,
          parent_territory_id: parentMun.territory_id,
          relation_type: 'CONTAINED_IN',
          valid_from: validFrom,
          valid_to: item.valid_to ?? null,
          weight: 1,
          source_ref: sourceRef,
        });
      }
      ingested++;
    }
    this.liveSyncedEstablishmentsCount += ingested;
    if (ingested > 0) this.lastSyncedAt = new Date().toISOString();
    return { ingestedEstablishments: ingested };
  }

  /**
   * Registers verified regional/municipal memberships with explicit vigência and completeness flag (§05.2).
   */
  public ingestVerifiedMemberships(
    entries: TerritoryMembership[],
    options?: { markParentComplete?: string[] },
  ): { ingestedCount: number } {
    let count = 0;
    for (const m of entries) {
      if (!m.membership_id || !m.child_territory_id || !m.parent_territory_id || !m.valid_from) continue;
      this.addMembership(m);
      count++;
    }
    for (const parentId of options?.markParentComplete ?? []) {
      this.verifiedCompleteParentIds.add(parentId);
    }
    return { ingestedCount: count };
  }

  public hasVerifiedCompleteMembership(parentTerritoryId: string, competenceDate?: string): boolean {
    if (!this.verifiedCompleteParentIds.has(parentTerritoryId)) return false;
    const childMemberships = this.getMemberships(parentTerritoryId, competenceDate).filter(
      (m) => m.parent_territory_id === parentTerritoryId,
    );
    return childMemberships.length > 0;
  }

  public getById(territoryId: string): Territory | null {
    const direct = this.territories.get(territoryId);
    if (direct) return direct;
    // Support unambiguous legacy CIR-<code> / MACROSUS-<code> lookup if only one UF holds that code
    if (territoryId.startsWith('CIR-') || territoryId.startsWith('MACROSUS-')) {
      const isCir = territoryId.startsWith('CIR-');
      const code = territoryId.slice(isCir ? 4 : 9);
      const scheme: TerritoryScheme = isCir ? 'MS_CIR' : 'MS_MACRORREGIAO';
      const matches = Array.from(this.territories.values()).filter(
        (t) => t.scheme === scheme && t.official_code === code,
      );
      if (matches.length === 1) return matches[0];
    }
    return null;
  }

  /**
   * Strict IBGE 6-digit -> 7-digit conversion ONLY via official catalog or verified check-digit.
   */
  public convertIbge6To7(code6: string): {
    foundInCatalog: boolean;
    code7: string | null;
    territory: Territory | null;
    reason: string;
  } {
    const clean = String(code6 ?? '').trim();
    if (!/^\d{6}$/.test(clean)) {
      return {
        foundInCatalog: false,
        code7: null,
        territory: null,
        reason: `Código '${clean}' não é um código IBGE de 6 dígitos válido.`,
      };
    }
    const existing = this.byCode6.get(clean) ?? null;
    if (existing) {
      return {
        foundInCatalog: true,
        code7: existing.official_code,
        territory: existing,
        reason: 'Correspondência confirmada na tabela oficial carregada.',
      };
    }
    const dv = computeIbgeCheckDigit(clean);
    if (!dv) {
      return {
        foundInCatalog: false,
        code7: null,
        territory: null,
        reason: 'Falha no cálculo do dígito verificador oficial IBGE.',
      };
    }
    return {
      foundInCatalog: false,
      code7: `${clean}${dv}`,
      territory: null,
      reason: 'Dígito verificador calculado pela regra oficial IBGE (município ainda não sincronizado na tabela completa).',
    };
  }

  /**
   * Resolves a user-provided territory ID, official IBGE code (2, 6 or 7 digits), CNES code, UF sigla, or exact name.
   * Returns null if not found or if ambiguous (e.g. homonymous municipalities across UFs or colliding 7-digit IBGE/CNES) —
   * NEVER falls back to substring search or first-match bias (§05.1 / D07).
   */
  public resolveTerritory(query: string): Territory | null {
    const raw = String(query ?? '').trim();
    if (!raw) return null;

    const byId = this.getById(raw);
    if (byId) return byId;

    if (raw.toUpperCase() === 'BR' || normalizeSearchText(raw) === 'brasil') {
      return this.territories.get('BR') ?? null;
    }

    const cnesPrefixMatch = /^CNES[-\s:]?(\d{7})$/i.exec(raw);
    if (cnesPrefixMatch) {
      return this.byCnesCode7.get(cnesPrefixMatch[1]) ?? null;
    }

    // Exact 7-digit code: check both IBGE_MUN7 and CNES_ESTAB; fail closed on collision
    if (/^\d{7}$/.test(raw)) {
      const mun = this.byCode7.get(raw) ?? null;
      const cnes = this.byCnesCode7.get(raw) ?? null;
      if (mun && cnes) return null;
      return mun ?? cnes;
    }
    // Exact 6-digit DATASUS municipality code
    if (/^\d{6}$/.test(raw)) {
      return this.byCode6.get(raw) ?? null;
    }
    // Exact 2-digit UF code
    if (/^\d{2}$/.test(raw)) {
      return this.territories.get(`UF-${raw}`) ?? null;
    }

    const norm = normalizeSearchText(raw);
    const exactMatches: Territory[] = [];
    for (const t of this.territories.values()) {
      const sameShort = Boolean(t.short_name && normalizeSearchText(t.short_name) === norm);
      const sameName = normalizeSearchText(t.name) === norm;
      const sameUfSigla =
        Boolean(t.uf_sigla) &&
        (t.type === 'UF' || (t.type === 'DISTRITO_FEDERAL' && t.scheme === 'IBGE_UF')) &&
        normalizeSearchText(t.uf_sigla!) === norm;

      if (sameShort || sameName || sameUfSigla) {
        exactMatches.push(t);
      }
    }

    const unique = Array.from(new Map(exactMatches.map((t) => [t.territory_id, t])).values());
    return unique.length === 1 ? unique[0] : null;
  }

  /**
   * Fail-closed territorial resolution (§05.1 / D06 / D07):
   * Never defaults to 'BR' when territoryId/territoryQuery is missing, unknown, or ambiguous.
   */
  public requireTerritory(territoryId?: string | null, territoryQuery?: string | null): Territory {
    const idTrim = String(territoryId ?? '').trim();
    if (idTrim) {
      const byId = this.getById(idTrim);
      if (!byId) {
        throw new Error(`Território '${idTrim}' não encontrado no catálogo oficial.`);
      }
      return byId;
    }
    const qTrim = String(territoryQuery ?? '').trim();
    if (qTrim) {
      const resolved = this.resolveTerritory(qTrim);
      if (!resolved) {
        throw new Error(`Território '${qTrim}' ausente ou ambíguo; selecione o recorte na lista oficial.`);
      }
      return resolved;
    }
    throw new Error(
      'Recorte territorial obrigatório: selecione país, região, UF, região de saúde, município ou estabelecimento CNES.',
    );
  }

  public searchAllMatching(params?: {
    q?: string;
    type?: TerritoryType | 'ALL';
    ufCode?: string;
    parentId?: string;
    competenceDate?: string;
  }): Territory[] {
    const qNorm = params?.q ? normalizeSearchText(params.q) : '';
    const competence = params?.competenceDate?.trim() || '';
    const list: Territory[] = [];

    for (const t of this.territories.values()) {
      if (!t.selectable_in_ui) continue;
      if (params?.type && params.type !== 'ALL' && t.type !== params.type) continue;
      if (params?.ufCode && t.uf_code !== params.ufCode && t.official_code !== params.ufCode && t.uf_sigla !== params.ufCode) continue;
      if (params?.parentId && t.parent_id !== params.parentId) continue;
      if (competence) {
        if (t.valid_from > competence) continue;
        if (t.valid_to !== null && t.valid_to < competence) continue;
      }

      if (qNorm) {
        const hay = normalizeSearchText(
          `${t.name} ${t.short_name ?? ''} ${t.official_code} ${t.code_ibge6 ?? ''} ${t.uf_sigla ?? ''} ${t.territory_id}`,
        );
        if (!hay.includes(qNorm)) continue;
      }
      list.push(t);
    }

    const rankType = (tp: TerritoryType): number => {
      switch (tp) {
        case 'BRASIL':
          return 0;
        case 'GRANDE_REGIAO':
          return 1;
        case 'UF':
        case 'DISTRITO_FEDERAL':
          return 2;
        case 'MACRORREGIAO_SAUDE':
        case 'REGIAO_SAUDE':
          return 3;
        case 'REGIAO_INTERMEDIARIA':
        case 'REGIAO_IMEDIATA':
          return 4;
        case 'MUNICIPIO':
        case 'REGIAO_ADMINISTRATIVA_DF':
          return 5;
        case 'ESTABELECIMENTO':
          return 6;
        default:
          return 7;
      }
    };

    list.sort((a, b) => {
      const ra = rankType(a.type);
      const rb = rankType(b.type);
      if (ra !== rb) return ra - rb;
      const cmpName = normalizeSearchText(a.name).localeCompare(normalizeSearchText(b.name), 'pt-BR');
      if (cmpName !== 0) return cmpName;
      return a.territory_id.localeCompare(b.territory_id);
    });

    return list;
  }

  public searchPaginated(params?: {
    q?: string;
    type?: TerritoryType | 'ALL';
    ufCode?: string;
    parentId?: string;
    competenceDate?: string;
    cursor?: string | null;
    limit?: number;
  }): CatalogPage<Territory> {
    const limit = Math.min(200, Math.max(1, params?.limit ?? 80));
    const qClean = (params?.q ?? '').trim();
    const typeClean = params?.type && params.type !== 'ALL' ? params.type : 'ALL';
    const ufClean = (params?.ufCode ?? '').trim();
    const parentClean = (params?.parentId ?? '').trim();
    const compClean = (params?.competenceDate ?? '').trim();
    const filterSignature = `${typeClean}|${ufClean}|${parentClean}|${compClean}|${normalizeSearchText(qClean)}`;
    const catalogVersion = `${TERRITORY_CATALOG_VERSION}:N=${this.territories.size}`;

    let offset = 0;
    if (params?.cursor && params.cursor.trim().length > 0) {
      let decoded: { sig?: string; ver?: string; off?: number; lastId?: string } | null = null;
      try {
        const json = Buffer.from(params.cursor.trim(), 'base64url').toString('utf8');
        decoded = JSON.parse(json) as { sig?: string; ver?: string; off?: number; lastId?: string };
      } catch {
        throw new Error('Cursor de paginação territorial malformado ou inválido.');
      }
      if (
        !decoded ||
        decoded.sig !== filterSignature ||
        decoded.ver !== catalogVersion ||
        typeof decoded.off !== 'number' ||
        !Number.isInteger(decoded.off) ||
        decoded.off < 0
      ) {
        throw new Error(
          'Cursor de paginação territorial inválido ou desatualizado para o filtro ou versão atual do catálogo.',
        );
      }
      offset = decoded.off;
    }

    const allMatched = this.searchAllMatching({
      q: qClean || undefined,
      type: typeClean,
      ufCode: ufClean || undefined,
      parentId: parentClean || undefined,
      competenceDate: compClean || undefined,
    });

    const items = allMatched.slice(offset, offset + limit);
    const nextOffset = offset + items.length;
    const hasMore = nextOffset < allMatched.length;
    const encodeCursor = (off: number, lastId: string): string =>
      Buffer.from(
        JSON.stringify({ sig: filterSignature, ver: catalogVersion, off, lastId }),
        'utf8',
      ).toString('base64url');

    const nextCursor =
      hasMore && items.length > 0
        ? encodeCursor(nextOffset, items[items.length - 1].territory_id)
        : null;
    const prevCursor =
      offset > 0
        ? encodeCursor(Math.max(0, offset - limit), allMatched[Math.max(0, offset - 1)]?.territory_id ?? '')
        : null;

    return {
      items,
      totalAvailable: allMatched.length,
      returnedCount: items.length,
      nextCursor,
      prevCursor,
      hasMore,
      truncated: false,
      catalogVersion,
      filterEcho: {
        q: qClean || null,
        type: typeClean,
        ufCode: ufClean || null,
        parentId: parentClean || null,
        competenceDate: compClean || null,
        limit,
      },
    };
  }

  public search(params?: {
    q?: string;
    type?: TerritoryType | 'ALL';
    ufCode?: string;
    parentId?: string;
    competenceDate?: string;
    limit?: number;
  }): Territory[] {
    const limit = Math.min(200, Math.max(1, params?.limit ?? 60));
    const allMatched = this.searchAllMatching(params);
    return allMatched.slice(0, limit);
  }

  public getStats(): {
    catalogVersion: string;
    totalTerritories: number;
    byType: Record<string, number>;
    membershipsCount: number;
    crosswalksCount: number;
    liveSyncedMunicipalitiesCount: number;
    liveSyncedHealthRegionsCount: number;
    liveSyncedEstablishmentsCount: number;
    fullNationalMunicipalitiesLoaded: boolean;
    lastSyncedAt: string | null;
  } {
    const byType: Record<string, number> = {};
    for (const t of this.territories.values()) {
      byType[t.type] = (byType[t.type] ?? 0) + 1;
    }
    const munCount = (byType['MUNICIPIO'] ?? 0) + (this.territories.has('MUN-5300108') ? 1 : 0);
    return {
      catalogVersion: TERRITORY_CATALOG_VERSION,
      totalTerritories: this.territories.size,
      byType,
      membershipsCount: this.memberships.size,
      crosswalksCount: this.crosswalks.size,
      liveSyncedMunicipalitiesCount: this.liveSyncedMunicipalitiesCount,
      liveSyncedHealthRegionsCount: this.liveSyncedHealthRegionsCount,
      liveSyncedEstablishmentsCount: this.liveSyncedEstablishmentsCount,
      fullNationalMunicipalitiesLoaded: munCount >= 5570,
      lastSyncedAt: this.lastSyncedAt,
    };
  }

  public getMemberships(territoryId: string, competenceDate?: string): TerritoryMembership[] {
    return Array.from(this.memberships.values()).filter((m) => {
      if (m.child_territory_id !== territoryId && m.parent_territory_id !== territoryId) return false;
      if (competenceDate) {
        if (m.valid_from && m.valid_from > competenceDate) return false;
        if (m.valid_to && m.valid_to < competenceDate) return false;
      }
      return true;
    });
  }

  public getCrosswalks(territoryId: string, competenceDate?: string): TerritoryCrosswalk[] {
    return Array.from(this.crosswalks.values()).filter((c) => {
      if (c.from_territory_id !== territoryId && c.to_territory_id !== territoryId) return false;
      if (competenceDate) {
        if (c.valid_from && c.valid_from > competenceDate) return false;
        if (c.valid_to && c.valid_to < competenceDate) return false;
      }
      return true;
    });
  }
}

/**
 * Conservative Territorial Aggregation Rules (§05 / AUTO-07):
 * - Additive quantities: exact sum.
 * - Rates/ratios: k * (sum N_i) / (sum D_i), NEVER mean of rates.
 * - N:N crosswalk reallocation: fails closed if sum(weights) != 1 (tol 1e-6).
 */
export function aggregateAdditiveQuantities(values: number[]): {
  ok: boolean;
  total: number | null;
  reason: string;
} {
  if (!Array.isArray(values) || values.length === 0) {
    return { ok: false, total: null, reason: 'Conjunto vazio para agregação aditiva.' };
  }
  if (values.some((v) => typeof v !== 'number' || !Number.isFinite(v))) {
    return { ok: false, total: null, reason: 'Valor não-finito bloqueado na agregação aditiva.' };
  }
  const total = values.reduce((acc, v) => acc + v, 0);
  return { ok: true, total, reason: 'Soma aditiva conservativa válida.' };
}

export function aggregateRateConservatively(
  parts: Array<{ numerator: number; denominator: number }>,
  multiplierK = 100,
): {
  ok: boolean;
  rate: number | null;
  sumNumerator: number | null;
  sumDenominator: number | null;
  reason: string;
} {
  if (!Array.isArray(parts) || parts.length === 0) {
    return {
      ok: false,
      rate: null,
      sumNumerator: null,
      sumDenominator: null,
      reason: 'Nenhuma unidade fornecida para agregação de taxa.',
    };
  }
  let sumN = 0;
  let sumD = 0;
  for (const p of parts) {
    if (
      typeof p.numerator !== 'number' ||
      !Number.isFinite(p.numerator) ||
      typeof p.denominator !== 'number' ||
      !Number.isFinite(p.denominator) ||
      p.denominator < 0
    ) {
      return {
        ok: false,
        rate: null,
        sumNumerator: null,
        sumDenominator: null,
        reason: 'Numerador/denominador inválido bloqueado (proibido agregar taxas sem N e D válidos).',
      };
    }
    sumN += p.numerator;
    sumD += p.denominator;
  }
  if (sumD <= 0) {
    return {
      ok: false,
      rate: null,
      sumNumerator: sumN,
      sumDenominator: sumD,
      reason: 'Soma de denominadores <= 0: divisão por zero bloqueada (fail-closed).',
    };
  }
  return {
    ok: true,
    rate: (multiplierK * sumN) / sumD,
    sumNumerator: sumN,
    sumDenominator: sumD,
    reason: `Taxa agregada conservativamente por k * sum(N) / sum(D) (k=${multiplierK}); média simples de taxas proibida.`,
  };
}

export function applyConservativeCrosswalk(
  sourceValue: number,
  weights: Array<{ targetTerritoryId: string; weight: number }>,
  tolerance = 1e-6,
): {
  ok: boolean;
  allocations: Array<{ targetTerritoryId: string; allocatedValue: number; weight: number }>;
  weightSum: number;
  reason: string;
} {
  if (typeof sourceValue !== 'number' || !Number.isFinite(sourceValue)) {
    return { ok: false, allocations: [], weightSum: 0, reason: 'Valor de origem não-finito.' };
  }
  if (!Array.isArray(weights) || weights.length === 0) {
    return { ok: false, allocations: [], weightSum: 0, reason: 'Tabela de pesos de crosswalk vazia.' };
  }
  for (const w of weights) {
    if (typeof w.weight !== 'number' || !Number.isFinite(w.weight) || w.weight < 0) {
      return {
        ok: false,
        allocations: [],
        weightSum: 0,
        reason: `Peso inválido (${String(w.weight)}) em crosswalk N:N.`,
      };
    }
  }
  const weightSum = weights.reduce((acc, w) => acc + w.weight, 0);
  if (Math.abs(weightSum - 1) > tolerance) {
    return {
      ok: false,
      allocations: [],
      weightSum,
      reason: `Crosswalk N:N bloqueado (§05 / AUTO-07): soma dos pesos = ${weightSum.toFixed(6)} != 1 (tolerância ${tolerance}).`,
    };
  }
  return {
    ok: true,
    allocations: weights.map((w) => ({
      targetTerritoryId: w.targetTerritoryId,
      weight: w.weight,
      allocatedValue: sourceValue * w.weight,
    })),
    weightSum,
    reason: 'Realocação N:N conservativa válida (soma de pesos = 1).',
  };
}

export const territoryCatalog = new TerritoryCatalogEngine();

export function requireTerritory(territoryId?: string | null, territoryQuery?: string | null): Territory {
  return territoryCatalog.requireTerritory(territoryId, territoryQuery);
}

