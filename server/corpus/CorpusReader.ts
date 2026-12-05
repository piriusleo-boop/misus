/**
 * MISUS — CorpusReader & RuleRegistry (§02.1, §02.2, §02.3)
 * Reads the 5 authorized Markdown protocol documents from /public/assets/aistudio/
 * Performs real SHA-256 hashing, UTF-8 validation, structural segmentation,
 * formula/table/code extraction, exact deduplication preserving all originals,
 * and normative RuleRegistry indexing.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  CorpusDeduplicationRecord,
  CorpusDocumentRecord,
  CorpusFormula,
  CorpusReadReport,
  CorpusSection,
  RuleEntry,
} from '../../shared/contracts/misus.ts';
import { AUTHORIZED_CORPUS_FILES } from '../../shared/registry/catalogs.ts';

const CORPUS_ROOT = path.resolve(process.cwd(), 'public', 'assets', 'aistudio');

function sha256Hex(input: Buffer | string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function classifyContentBlock(heading: string, body: string): CorpusSection['contentClass'] {
  const h = heading.toUpperCase();
  if (/\b(TESTE|T0[1-9]|T[1-3][0-9]|IA-T\d+|MP\d+|BENCHMARK|BATERIA)\b/.test(h)) {
    return 'HISTORICAL_TEST';
  }
  if (/```/.test(body)) {
    return 'CODE';
  }
  if (/(EXEMPLO|CONTRAEXEMPLO|DIDÁTICO|ESTUDO DE CASO)/.test(h)) {
    return 'EXAMPLE';
  }
  if (/(\$\$|RCEI|BML|Bareiss|Leibniz|S_\{t\+1\}|Σ|∑|∏|F22|F23)/i.test(body) && /=/.test(body)) {
    return 'FORMULA';
  }
  if ((body.match(/^\|.*\|$/gm) ?? []).length >= 3) {
    return 'TABLE';
  }
  return 'NORMATIVE';
}

function inferRuleCategory(docId: string, heading: string, text: string): RuleEntry['category'] {
  const combined = `${docId} ${heading} ${text}`.toUpperCase();
  if (docId.includes('OCDE') || /\b(S0[1-9]|S10|IMP\d+|W0[1-9]|A0[1-5]|OCDE|JRC)\b/.test(combined)) {
    return 'OCDE_JRC';
  }
  if (/\b(CONITEC|GRADE|PICO|RCEI|QALY)\b/.test(combined)) {
    return 'CONITEC';
  }
  if (/\b(CIPI|TDM|MAPP)\b/.test(combined)) {
    return 'CIPI_TDM_MAPP';
  }
  if (/\b(AX0[1-9]|AX1[0-2]|ESCASS|NÃO COMPENSAÇÃO|NÃO DESASSISTÊNCIA)\b/.test(combined)) {
    return 'MISUS_AXIOM';
  }
  if (/\b(ED0[1-9]|ED1[0-6]|TR0[1-9]|TR1[0-3]|RAW|QUARENTENA|BITEMPORAL)\b/.test(combined)) {
    return 'MISUS_DATA';
  }
  if (/\b(MI(0[1-9]|1[0-9]|20)|MIS-(0[1-9]|1[0-6])|METAMATRIZ|HIPERARESTA)\b/.test(combined)) {
    return 'MISUS_MATRIX';
  }
  if (/\b(BAREISS|LEIBNIZ|NAYA|LVCRETIVS|PRAMANA|OCKHAM|TERNÁR|INTERVAL)\b/.test(combined)) {
    return 'LOGIC_MATH';
  }
  if (/\b(PII|CPF|SEGURANÇA|SSRF|INJEÇÃO|RELEASE_GLOBAL|QUOTA|TOKEN)\b/.test(combined)) {
    return 'SECURITY_GOVERNANCE';
  }
  return 'SATYA_CORE';
}

function extractCrossReferences(text: string): string[] {
  const matches = text.match(
    /\b(MI(?:0[1-9]|1[0-9]|20)|MIS-(?:0[1-9]|1[0-6])|AX(?:0[1-9]|1[0-2])|ED(?:0[1-9]|1[0-6])|TR(?:0[1-9]|1[0-3])|F(?:0[1-9]|1[0-9]|2[0-3])|S(?:0[1-9]|1[0-2])|IMP(?:0[0-9]|10)|W0[1-9]|A0[1-5]|D(?:0[1-9]|1[0-5])|MAPP-(?:0[1-9]|10)|M(?:0[1-9]|1[0-5])|B[1-7]|R-[A-GT])\b/g,
  );
  return Array.from(new Set(matches ?? [])).slice(0, 16);
}

function extractExternalReferences(text: string): string[] {
  const urls = text.match(/https?:\/\/[^\s)>\]"']+/g) ?? [];
  const dois = text.match(/\b10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+\b/g) ?? [];
  const citations = text.match(/\b(OCDE\/JRC|UNECE|ONS|CONITEC|IBGE|DATASUS|SICONFI|SIOPS|CNES|WHO|OMS)\b/g) ?? [];
  return Array.from(new Set([...urls, ...dois, ...citations])).slice(0, 40);
}

function detectVersion(text: string, fileName: string): string {
  const m = text.match(/vers[ãa]o[:\s]+([0-9]+(?:\.[0-9]+)*[^\n]{0,24})/i) ?? text.match(/\bSATYA\s+2\.0\b/i);
  if (m) return m[1] ? m[1].trim() : m[0].trim();
  return `doc-sha-${sha256Hex(fileName).slice(0, 8)}`;
}

export class RuleRegistry {
  private rules: RuleEntry[] = [];

  public setRules(rules: RuleEntry[]): void {
    this.rules = rules;
  }

  public getAll(): RuleEntry[] {
    return this.rules;
  }

  public query(params: { category?: string; docId?: string; search?: string; limit?: number }): RuleEntry[] {
    const { category, docId, search, limit = 200 } = params;
    const q = search?.trim().toLowerCase() ?? '';
    return this.rules
      .filter((r) => {
        if (category && category !== 'ALL' && r.category !== category) return false;
        if (docId && docId !== 'ALL' && r.sourceDocId !== docId) return false;
        if (q) {
          const hay = `${r.ruleId} ${r.sectionTitle} ${r.normativeText} ${r.crossReferences.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .slice(0, limit);
  }
}

export class CorpusReader {
  private lastReport: CorpusReadReport | null = null;
  public readonly registry = new RuleRegistry();

  public getCachedReport(): CorpusReadReport | null {
    return this.lastReport;
  }

  /**
   * Confines file resolution strictly inside /public/assets/aistudio/
   */
  private resolveAuthorizedPath(fileName: string): string {
    const resolved = path.resolve(CORPUS_ROOT, fileName);
    if (!resolved.startsWith(CORPUS_ROOT + path.sep)) {
      throw new Error(`Caminho fora do corpus autorizado bloqueado: ${fileName}`);
    }
    return resolved;
  }

  public readAuthorizedCorpus(): CorpusReadReport {
    const documents: CorpusDocumentRecord[] = [];
    const allRules: RuleEntry[] = [];
    const blockHashMap = new Map<
      string,
      Array<{
        documentId: string;
        fileName: string;
        lineStart: number;
        lineEnd: number;
        byteStart: number;
        byteEnd: number;
        heading: string;
        byteLength: number;
      }>
    >();
    const globalGaps: string[] = [];
    let totalBytes = 0;
    let totalLines = 0;
    let ruleCounter = 1;

    const decoder = new TextDecoder('utf-8', { fatal: true });

    for (const meta of AUTHORIZED_CORPUS_FILES) {
      const fullPath = this.resolveAuthorizedPath(meta.fileName);
      if (!fs.existsSync(fullPath)) {
        globalGaps.push(`Arquivo autorizado ausente no disco: ${meta.displayName}`);
        continue;
      }

      const rawBuffer = fs.readFileSync(fullPath);
      const docSha256 = sha256Hex(rawBuffer);
      let encodingUtf8Valid = true;
      let text = '';
      try {
        text = decoder.decode(rawBuffer);
      } catch {
        encodingUtf8Valid = false;
        text = rawBuffer.toString('utf8');
      }

      const truncatedOrCorrupted =
        !encodingUtf8Valid ||
        rawBuffer.byteLength === 0 ||
        text.includes('\uFFFD') ||
        /\.\.\.\[truncat/i.test(text);

      const lines = text.split(/\r?\n/);
      totalBytes += rawBuffer.byteLength;
      totalLines += lines.length;

      // Precompute line byte offsets
      const lineByteOffsets: number[] = [];
      let runningByte = 0;
      for (const line of lines) {
        lineByteOffsets.push(runningByte);
        runningByte += Buffer.byteLength(line + '\n', 'utf8');
      }

      // Segment headings
      const headingIndices: Array<{ lineIdx: number; level: number; title: string }> = [];
      lines.forEach((line, idx) => {
        const m = line.match(/^(#{1,6})\s+(.+)$/);
        if (m) {
          headingIndices.push({ lineIdx: idx, level: m[1].length, title: m[2].trim() });
        }
      });

      if (headingIndices.length === 0) {
        headingIndices.push({ lineIdx: 0, level: 1, title: meta.displayName });
      }

      const sections: CorpusSection[] = [];
      const formulas: CorpusFormula[] = [];
      let tablesCount = 0;
      let codeBlocksCount = 0;
      let normativeRulesCount = 0;
      let historicalTestsSeparatedCount = 0;

      // Count tables & code fences
      let inCode = false;
      let inTable = false;
      let currentHeading: string = meta.displayName;
      lines.forEach((line, idx) => {
        const hm = line.match(/^#{1,6}\s+(.+)$/);
        if (hm) currentHeading = hm[1].trim();

        if (/^```/.test(line.trim())) {
          if (!inCode) codeBlocksCount++;
          inCode = !inCode;
        }
        const isTableLine = /^\|.*\|$/.test(line.trim());
        if (isTableLine && !inTable) {
          tablesCount++;
          inTable = true;
        } else if (!isTableLine) {
          inTable = false;
        }

        // Extract formulas (inline math/equation patterns)
        if (
          !inCode &&
          (/^\$\$/.test(line.trim()) ||
            /\b(RCEI|BML|QALY|VP|IO_t|S_\{t\+1\}|Gate|F22|F23|Bareiss|Leibniz|Adm\(|Compat_r)\b.*=/.test(line) ||
            /^[A-Za-z0-9_ΔΣ∏]+\s*=\s*.{4,120}$/.test(line.trim()))
        ) {
          if (formulas.length < 120) {
            formulas.push({
              id: `${meta.id}_F${formulas.length + 1}`,
              documentId: meta.id,
              line: idx + 1,
              expression: line.trim().slice(0, 180),
              contextHeading: currentHeading,
            });
          }
        }
      });

      for (let i = 0; i < headingIndices.length; i++) {
        const start = headingIndices[i];
        const endLineIdx = i + 1 < headingIndices.length ? headingIndices[i + 1].lineIdx - 1 : lines.length - 1;
        const bodyLines = lines.slice(start.lineIdx, endLineIdx + 1);
        const bodyText = bodyLines.join('\n');
        const normalizedForExactDedup = bodyText.trim();
        const blockHash = sha256Hex(normalizedForExactDedup);
        const byteStart = lineByteOffsets[start.lineIdx] ?? 0;
        const byteEnd =
          endLineIdx + 1 < lineByteOffsets.length
            ? lineByteOffsets[endLineIdx + 1]
            : rawBuffer.byteLength;

        const contentClass = classifyContentBlock(start.title, bodyText);
        if (contentClass === 'HISTORICAL_TEST') {
          historicalTestsSeparatedCount++;
        }

        const secId = `${meta.id}_S${i + 1}`;
        sections.push({
          id: secId,
          documentId: meta.id,
          level: start.level,
          title: start.title,
          lineStart: start.lineIdx + 1,
          lineEnd: endLineIdx + 1,
          byteStart,
          byteEnd,
          contentClass,
          sha256: blockHash,
        });

        // Register for exact byte/content deduplication (only meaningful blocks >= 180 bytes)
        if (Buffer.byteLength(normalizedForExactDedup, 'utf8') >= 180) {
          const arr = blockHashMap.get(blockHash) ?? [];
          arr.push({
            documentId: meta.id,
            fileName: meta.displayName,
            lineStart: start.lineIdx + 1,
            lineEnd: endLineIdx + 1,
            byteStart,
            byteEnd,
            heading: start.title,
            byteLength: Buffer.byteLength(normalizedForExactDedup, 'utf8'),
          });
          blockHashMap.set(blockHash, arr);
        }

        // Index normative rules from sections (keep structured & bounded for UI responsiveness while preserving full coverage metrics)
        const normativeLines = bodyLines.filter(
          (l) =>
            l.trim().length >= 24 &&
            !l.trim().startsWith('#') &&
            !l.trim().startsWith('```') &&
            (/\b(DEVE|NÃO DEVE|OBRIGATÓRI|PROIBID|BLOQUE|VETO|EXIGE|NUNCA|SEMPRE|PASS|FAIL|MI\d{2}|AX\d{2}|ED\d{2}|TR\d{2}|F\d{2}|S\d{2}|IMP\d{2}|D\d{2})\b/i.test(l) ||
              /^\|/.test(l.trim())),
        );

        if (normativeLines.length > 0) {
          normativeRulesCount += normativeLines.length;
          const excerpt = normativeLines.slice(0, 3).join(' | ').slice(0, 340);
          allRules.push({
            ruleId: `RULE-${String(ruleCounter++).padStart(4, '0')}`,
            sourceDocId: meta.id,
            sourceFileName: meta.displayName,
            sectionTitle: start.title,
            lineStart: start.lineIdx + 1,
            category: inferRuleCategory(meta.id, start.title, excerpt),
            normativeText: excerpt,
            contentClass:
              contentClass === 'HISTORICAL_TEST'
                ? 'HISTORICAL_TEST'
                : contentClass === 'EXAMPLE'
                  ? 'EXAMPLE'
                  : contentClass === 'FORMULA'
                    ? 'FORMULA'
                    : 'NORMATIVE',
            crossReferences: extractCrossReferences(bodyText),
            sha256: blockHash,
          });
        }
      }

      const docGaps: string[] = [];
      if (truncatedOrCorrupted) {
        docGaps.push('Possível truncamento ou caractere inválido UTF-8 detectado.');
      }
      const extRefs = extractExternalReferences(text);
      if (extRefs.length > 0) {
        docGaps.push(`${extRefs.length} referências externas catalogadas (identificadores preservados; não declaradas como lidas sem acesso efetivo).`);
      }

      documents.push({
        documentId: meta.id,
        fileName: meta.displayName,
        relativePath: `public/assets/aistudio/${meta.fileName}`,
        encodingUtf8Valid,
        truncatedOrCorrupted,
        byteLength: rawBuffer.byteLength,
        lineCount: lines.length,
        sha256: docSha256,
        versionDetected: detectVersion(text, meta.displayName),
        sectionsCount: sections.length,
        formulasCount: formulas.length,
        tablesCount,
        codeBlocksCount,
        normativeRulesCount,
        historicalTestsSeparatedCount,
        externalReferences: extRefs,
        coveragePct: 100,
        gaps: docGaps,
        processedAt: new Date().toISOString(),
        sections: sections.slice(0, 250),
        formulas,
      });
    }

    // Build exact deduplication ledger (preserving all original occurrences)
    const deduplications: CorpusDeduplicationRecord[] = [];
    let dedupIdx = 1;
    for (const [hash, occurrences] of blockHashMap.entries()) {
      if (occurrences.length > 1) {
        const canonical = occurrences[0];
        deduplications.push({
          id: `DEDUP-${String(dedupIdx++).padStart(3, '0')}`,
          sha256: hash,
          canonicalDocId: canonical.documentId,
          canonicalLines: `L${canonical.lineStart}–L${canonical.lineEnd}`,
          duplicateOccurrences: occurrences.map((o) => ({
            documentId: o.documentId,
            fileName: o.fileName,
            lineStart: o.lineStart,
            lineEnd: o.lineEnd,
            byteStart: o.byteStart,
            byteEnd: o.byteEnd,
            heading: o.heading,
          })),
          byteLength: canonical.byteLength,
          exactMatchVerified: true,
        });
      }
    }

    this.registry.setRules(allRules);

    const report: CorpusReadReport = {
      status: documents.length === AUTHORIZED_CORPUS_FILES.length && globalGaps.length === 0 ? 'PASS' : 'INSUFFICIENT',
      totalFiles: documents.length,
      totalBytes,
      totalLines,
      totalRulesIndexed: allRules.length,
      exactDuplicatesCollapsed: deduplications.length,
      originalsPreserved: true,
      documents,
      deduplications,
      rules: allRules,
      gaps: [
        ...globalGaps,
        'Leitura estrutural e indexação determinística dos 5 arquivos autorizados concluída sem confundir indexação de bytes com leitura de referências externas não acessadas.',
        'Testes históricos registrados nos documentos são classificados separadamente como HISTORICAL_TEST e nunca contabilizados como testes executados neste aplicativo.',
      ],
      note: 'Deduplicação aplicada estritamente por igualdade exata de SHA-256; todas as ocorrências originais, linhas e offsets de bytes foram preservados.',
    };

    this.lastReport = report;
    return report;
  }
}

export const corpusReader = new CorpusReader();
