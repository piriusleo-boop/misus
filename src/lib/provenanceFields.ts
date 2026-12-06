/**
 * MISUS — Pure 24-Field Provenance Formatter (P17, §17.3 + NC10 P07)
 * Decoupled from JSX so tests can deterministically verify all 24 mandatory fields.
 */
import type { ProvenanceRecord } from '../../shared/contracts/misus.ts';

export interface ProvenanceFieldItem {
  index: number;
  key: string;
  label: string;
  value: string;
}

export function buildProvenance24Fields(provenance: ProvenanceRecord): ProvenanceFieldItem[] {
  const ancestrySummary = provenance.ancestryStats
    ? `método=${provenance.ancestryStats.originBreakdownMethod} (reais=${provenance.ancestryStats.realRatioPct}%, imputados=${provenance.ancestryStats.imputationRatioPct}%, sintéticos=${provenance.ancestryStats.syntheticRatioPct}%, ancestrais=${provenance.ancestryStats.totalAncestors})`
    : `Nó primário sem composição de múltiplos ancestrais (origem=${provenance.origin})`;

  const syntheticTrace =
    provenance.syntheticRunId || provenance.syntheticSpecSha256
      ? `Run=${provenance.syntheticRunId ?? '—'} · SpecSHA256=${provenance.syntheticSpecSha256 ? `${provenance.syntheticSpecSha256.slice(0, 16)}…` : '—'}`
      : 'Não aplicável (registro não oriundo de SyntheticRun formal)';

  const lineageText =
    provenance.lineagePath.length > 0 ? provenance.lineagePath.join(' → ') : 'Raiz sem predecessores registrados';
  const allowedText =
    provenance.allowedUses.length > 0 ? provenance.allowedUses.join('; ') : 'Uso exploratório restrito ao protótipo';
  const prohibitedText =
    provenance.prohibitedUses.length > 0 ? provenance.prohibitedUses.join('; ') : 'Decisão clínica ou orçamentária real';

  return [
    { index: 1, key: 'id', label: '1. ID de proveniência', value: provenance.id },
    { index: 2, key: 'origin', label: '2. Origem / Natureza', value: `${provenance.origin} (${provenance.originLabel})` },
    { index: 3, key: 'whyNotReal', label: '3. Motivo de não ser dado real', value: provenance.whyNotReal },
    { index: 4, key: 'realSourceAttempted', label: '4. Fonte real tentada', value: provenance.realSourceAttempted },
    { index: 5, key: 'realAccessStatus', label: '5. Status do acesso real', value: provenance.realAccessStatus },
    { index: 6, key: 'realAccessTimestamp', label: '6. Timestamp do acesso real', value: provenance.realAccessTimestamp },
    { index: 7, key: 'generationOrImputationMethod', label: '7. Método de geração / imputação', value: provenance.generationOrImputationMethod },
    { index: 8, key: 'methodReference', label: '8. Referência metodológica', value: provenance.methodReference },
    { index: 9, key: 'parametersAndSeed', label: '9. Parâmetros e semente (seed)', value: provenance.parametersAndSeed },
    { index: 10, key: 'modelAssumptions', label: '10. Premissas do modelo', value: provenance.modelAssumptions },
    { index: 11, key: 'missingnessMechanism', label: '11. Mecanismo de ausência', value: provenance.missingnessMechanism },
    { index: 12, key: 'uncertaintyAndInterval', label: '12. Incerteza e intervalo', value: provenance.uncertaintyAndInterval },
    { index: 13, key: 'imputationRatioPct', label: '13. Proporção imputada (%)', value: `${provenance.imputationRatioPct}%` },
    { index: 14, key: 'syntheticRatioPct', label: '14. Proporção sintética (%)', value: `${provenance.syntheticRatioPct}%` },
    { index: 15, key: 'sensitivitySummary', label: '15. Resumo de sensibilidade', value: provenance.sensitivitySummary },
    { index: 16, key: 'epistemicState', label: '16. Estado epistêmico', value: provenance.epistemicState },
    { index: 17, key: 'operationalStatus', label: '17. Status operacional', value: provenance.operationalStatus },
    { index: 18, key: 'versionAndTimestamp', label: '18. Versão e timestamp', value: provenance.versionAndTimestamp },
    { index: 19, key: 'lineagePath', label: '19. Linhagem (pipeline)', value: lineageText },
    { index: 20, key: 'allowedUses', label: '20. Usos permitidos', value: allowedText },
    { index: 21, key: 'prohibitedUses', label: '21. Usos proibidos', value: prohibitedText },
    { index: 22, key: 'ancestryStats', label: '22. Proveniência por ancestralidade (NC10)', value: ancestrySummary },
    { index: 23, key: 'syntheticTrace', label: '23. Rastreabilidade SyntheticRun / Spec', value: syntheticTrace },
    { index: 24, key: 'susDisclaimer', label: '24. Aviso institucional SUS', value: provenance.susDisclaimer },
  ];
}
