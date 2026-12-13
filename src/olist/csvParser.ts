import { OLIST_SCHEMAS } from './schema';
import type {
  CsvValidationIssue,
  ImportedOlistFile,
  OlistSchemaSpec,
  OlistTableKey,
  StoredOlistTable,
} from './types';

/**
 * Fast RFC-4180 compliant CSV parser that tracks raw record lines,
 * handles quoted commas/newlines/escaped quotes, strips UTF-8 BOM,
 * and validates headers & malformed rows against official Olist schemas.
 */
export function parseCsvMatrix(rawText: string): {
  headers: string[];
  rows: string[][];
  malformedRowNumbers: number[];
} {
  const text = rawText.charCodeAt(0) === 0xfeff ? rawText.slice(1) : rawText;
  const records: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField);
        currentField = '';
      } else if (ch === '\r') {
        if (i + 1 < text.length && text[i + 1] === '\n') {
          i++;
        }
        currentRow.push(currentField);
        records.push(currentRow);
        currentRow = [];
        currentField = '';
      } else if (ch === '\n') {
        currentRow.push(currentField);
        records.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    records.push(currentRow);
  }

  // Drop trailing blank lines
  while (
    records.length > 0 &&
    records[records.length - 1].length === 1 &&
    records[records.length - 1][0].trim() === ''
  ) {
    records.pop();
  }

  if (records.length === 0) {
    return { headers: [], rows: [], malformedRowNumbers: [] };
  }

  const headers = records[0].map((h) => h.trim());
  const expectedColCount = headers.length;
  const validRows: string[][] = [];
  const malformedRowNumbers: number[] = [];

  for (let r = 1; r < records.length; r++) {
    const row = records[r];
    if (row.length === 1 && row[0].trim() === '') continue;
    if (row.length !== expectedColCount) {
      malformedRowNumbers.push(r + 1);
    } else {
      validRows.push(row);
    }
  }

  return { headers, rows: validRows, malformedRowNumbers };
}

export function detectOlistSchema(
  fileName: string,
  headers: string[]
): { schema: OlistSchemaSpec | null; matchConfidence: 'exact_filename' | 'header_match' | 'none' } {
  const baseName = fileName.split(/[/\\]/).pop()?.toLowerCase() ?? '';
  const byFilename = OLIST_SCHEMAS.find((s) => s.expectedFilename.toLowerCase() === baseName);
  if (byFilename) {
    return { schema: byFilename, matchConfidence: 'exact_filename' };
  }

  const headerSet = new Set(headers.map((h) => h.toLowerCase()));
  let bestSchema: OlistSchemaSpec | null = null;
  let bestScore = 0;

  for (const spec of OLIST_SCHEMAS) {
    const requiredMatches = spec.requiredHeaders.filter((h) => headerSet.has(h.toLowerCase())).length;
    if (requiredMatches === spec.requiredHeaders.length && requiredMatches > bestScore) {
      bestScore = requiredMatches;
      bestSchema = spec;
    }
  }

  if (bestSchema) {
    return { schema: bestSchema, matchConfidence: 'header_match' };
  }

  return { schema: null, matchConfidence: 'none' };
}

export function validateAndBuildOlistTable(params: {
  fileName: string;
  fileSizeBytes: number;
  csvText: string;
  importedAt?: string;
}): StoredOlistTable {
  const { fileName, fileSizeBytes, csvText, importedAt = new Date().toISOString() } = params;
  const issues: CsvValidationIssue[] = [];
  const { headers, rows, malformedRowNumbers } = parseCsvMatrix(csvText);

  if (headers.length === 0) {
    issues.push({
      type: 'empty_file',
      message: 'The uploaded CSV file contains no header row or data records.',
    });
    return {
      meta: {
        id: `${fileName}-${Date.now()}`,
        tableKey: null,
        fileName,
        fileSizeBytes,
        importedAt,
        rowCount: 0,
        columnCount: 0,
        headers: [],
        validationStatus: 'Invalid',
        issues,
        previewRows: [],
      },
      rows: [],
    };
  }

  // Check duplicate or empty headers
  const seenHeaders = new Set<string>();
  const duplicateHeaders: string[] = [];
  headers.forEach((h, idx) => {
    const normalized = h.toLowerCase();
    if (!h) {
      issues.push({
        type: 'missing_header',
        message: `Column ${idx + 1} has an empty header name.`,
      });
    } else if (seenHeaders.has(normalized)) {
      duplicateHeaders.push(h);
    } else {
      seenHeaders.add(normalized);
    }
  });

  if (duplicateHeaders.length > 0) {
    issues.push({
      type: 'duplicate_header',
      message: `Duplicate column headers detected: ${[...new Set(duplicateHeaders)].join(', ')}.`,
    });
  }

  const { schema } = detectOlistSchema(fileName, headers);
  let tableKey: OlistTableKey | null = null;

  if (!schema) {
    issues.push({
      type: 'unrecognized_schema',
      message: `File "${fileName}" does not match any of the 9 official Olist dataset schemas (olistbr/brazilian-ecommerce).`,
    });
  } else {
    tableKey = schema.key;
    const lowerHeaders = new Set(headers.map((h) => h.toLowerCase()));
    const missingReq = schema.requiredHeaders.filter((req) => !lowerHeaders.has(req.toLowerCase()));
    if (missingReq.length > 0) {
      issues.push({
        type: 'missing_header',
        message: `Missing required ${schema.label} columns: ${missingReq.join(', ')}.`,
      });
    }
  }

  if (malformedRowNumbers.length > 0) {
    const sample = malformedRowNumbers.slice(0, 5).join(', ');
    issues.push({
      type: 'malformed_row',
      message: `${malformedRowNumbers.length} malformed row(s) with mismatched column count skipped (e.g. lines ${sample}).`,
      rowNumber: malformedRowNumbers[0],
    });
  }

  if (rows.length === 0) {
    issues.push({
      type: 'empty_file',
      message: 'Header row found, but 0 valid data rows were parsed.',
    });
  }

  // Convert parsed rows to keyed objects using normalized headers
  const objects: Record<string, string>[] = new Array(rows.length);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = r[c] ?? '';
    }
    objects[i] = obj;
  }

  const hasFatal = issues.some(
    (iss) =>
      iss.type === 'empty_file' ||
      iss.type === 'missing_header' ||
      iss.type === 'duplicate_header' ||
      iss.type === 'unrecognized_schema'
  );

  const validationStatus: ImportedOlistFile['validationStatus'] = hasFatal
    ? 'Invalid'
    : issues.length > 0
      ? 'Warnings'
      : 'Valid';

  const meta: ImportedOlistFile = {
    id: `${tableKey ?? 'unknown'}-${fileName}`,
    tableKey,
    fileName,
    fileSizeBytes,
    importedAt,
    rowCount: objects.length,
    columnCount: headers.length,
    headers,
    validationStatus,
    issues,
    previewRows: objects.slice(0, 50),
  };

  return {
    meta,
    rows: hasFatal ? [] : objects,
  };
}
