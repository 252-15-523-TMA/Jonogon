export type ExportFormat = "json" | "csv" | "jsonl" | "yaml" | "xml" | "markdown" | "geojson";

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function toCSV(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(",")),
  ];
  return lines.join("\n");
}

export function toJSONL(rows: Record<string, unknown>[]): string {
  return rows.map((row) => JSON.stringify(row)).join("\n");
}

function escapeYamlScalar(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  const str = String(value);
  if (str === "" || /[:#\n\r{}[\],&*!|>'"%@`]/.test(str) || /^\s|\s$/.test(str)) {
    return JSON.stringify(str);
  }
  return str;
}

export function toYAML(data: unknown, indent = 0): string {
  const pad = "  ".repeat(indent);
  if (Array.isArray(data)) {
    if (data.length === 0) return "[]";
    return data
      .map((item) => {
        if (item && typeof item === "object") {
          const nested = toYAML(item, indent + 1).trimStart();
          return `${pad}- ${nested}`;
        }
        return `${pad}- ${escapeYamlScalar(item)}`;
      })
      .join("\n");
  }
  if (data && typeof data === "object") {
    const entries = Object.entries(data as Record<string, unknown>);
    if (entries.length === 0) return "{}";
    return entries
      .map(([k, v]) => {
        if (v && typeof v === "object") {
          return `${pad}${k}:\n${toYAML(v, indent + 1)}`;
        }
        return `${pad}${k}: ${escapeYamlScalar(v)}`;
      })
      .join("\n");
  }
  return `${pad}${escapeYamlScalar(data)}`;
}

function escapeXml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function toXML(rows: Record<string, unknown>[], rootName = "records", itemName = "record"): string {
  const body = rows
    .map((row) => {
      const fields = Object.entries(row)
        .map(([key, val]) => {
          const tag = key.replace(/[^a-zA-Z0-9_-]/g, "_");
          const content = typeof val === "object" && val !== null ? JSON.stringify(val) : val;
          return `    <${tag}>${escapeXml(content)}</${tag}>`;
        })
        .join("\n");
      return `  <${itemName}>\n${fields}\n  </${itemName}>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<${rootName}>\n${body}\n</${rootName}>`;
}

export function toMarkdownTable(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "_No records_";
  const headers = Array.from(new Set(rows.flatMap((row) => Object.keys(row)))).slice(0, 8);
  const headerLine = `| ${headers.join(" | ")} |`;
  const dividerLine = `| ${headers.map(() => "---").join(" | ")} |`;
  const bodyLines = rows.map(
    (row) =>
      `| ${headers
        .map((h) => {
          const val = row[h];
          const text = typeof val === "object" && val !== null ? JSON.stringify(val) : String(val ?? "");
          return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
        })
        .join(" | ")} |`
  );
  return [headerLine, dividerLine, ...bodyLines].join("\n");
}

export type ParsedStructuredData = {
  format: string;
  rowCount: number;
  columns: string[];
  emptyCells: number;
  previewRows: Record<string, string>[];
  warnings: string[];
};

export function parseCsvLine(line: string, delimiter = ","): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseStructuredText(filename: string, rawText: string): ParsedStructuredData {
  const lower = filename.toLowerCase();
  const warnings: string[] = [];

  if (lower.endsWith(".json")) {
    try {
      const parsed = JSON.parse(rawText) as unknown;
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const rows = arr.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"));
      const columns = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
      let emptyCells = 0;
      const previewRows = rows.slice(0, 5).map((row) => {
        const out: Record<string, string> = {};
        for (const col of columns.slice(0, 8)) {
          const v = row[col];
          if (v === null || v === undefined || v === "") emptyCells += 1;
          out[col] = typeof v === "object" ? JSON.stringify(v) : String(v ?? "");
        }
        return out;
      });
      return { format: "JSON", rowCount: rows.length, columns, emptyCells, previewRows, warnings };
    } catch {
      warnings.push("Invalid JSON syntax detected.");
      return { format: "JSON (Invalid)", rowCount: 0, columns: [], emptyCells: 0, previewRows: [], warnings };
    }
  }

  if (lower.endsWith(".jsonl") || lower.endsWith(".ndjson")) {
    const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const rows: Record<string, unknown>[] = [];
    lines.forEach((line, idx) => {
      try {
        const obj = JSON.parse(line) as unknown;
        if (obj && typeof obj === "object" && !Array.isArray(obj)) rows.push(obj as Record<string, unknown>);
      } catch {
        warnings.push(`Malformed JSONL object at line ${idx + 1}`);
      }
    });
    const columns = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
    const previewRows = rows.slice(0, 5).map((r) =>
      Object.fromEntries(columns.slice(0, 8).map((c) => [c, String(r[c] ?? "")]))
    );
    return { format: "JSONL", rowCount: rows.length, columns, emptyCells: 0, previewRows, warnings };
  }

  if (lower.endsWith(".csv") || lower.endsWith(".tsv")) {
    const delimiter = lower.endsWith(".tsv") ? "\t" : ",";
    const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) {
      return { format: lower.endsWith(".tsv") ? "TSV" : "CSV", rowCount: 0, columns: [], emptyCells: 0, previewRows: [], warnings: ["Empty tabular file"] };
    }
    const columns = parseCsvLine(lines[0], delimiter);
    let emptyCells = 0;
    const previewRows: Record<string, string>[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cells = parseCsvLine(lines[i], delimiter);
      if (cells.length !== columns.length) {
        warnings.push(`Row ${i + 1} has ${cells.length} columns (expected ${columns.length})`);
      }
      const rowObj: Record<string, string> = {};
      columns.forEach((col, cIdx) => {
        const val = cells[cIdx] ?? "";
        if (!val) emptyCells += 1;
        rowObj[col] = val;
      });
      if (previewRows.length < 5) previewRows.push(rowObj);
    }
    return {
      format: lower.endsWith(".tsv") ? "TSV" : "CSV",
      rowCount: Math.max(0, lines.length - 1),
      columns,
      emptyCells,
      previewRows,
      warnings: warnings.slice(0, 5),
    };
  }

  if (lower.endsWith(".xml")) {
    const tagMatches = Array.from(rawText.matchAll(/<([a-zA-Z0-9_:-]+)[^>]*>([^<]+)<\/\1>/g));
    const columns = Array.from(new Set(tagMatches.map((m) => m[1]))).slice(0, 10);
    return {
      format: "XML",
      rowCount: tagMatches.length,
      columns,
      emptyCells: 0,
      previewRows: tagMatches.slice(0, 5).map((m) => ({ tag: m[1], value: m[2].trim() })),
      warnings,
    };
  }

  if (lower.endsWith(".yaml") || lower.endsWith(".yml")) {
    const kvLines = rawText.split(/\r?\n/).filter((l) => /^\s*[a-zA-Z0-9_-]+\s*:/.test(l));
    const columns = Array.from(new Set(kvLines.map((l) => l.split(":")[0].trim()))).slice(0, 12);
    return {
      format: "YAML",
      rowCount: kvLines.length,
      columns,
      emptyCells: 0,
      previewRows: [],
      warnings,
    };
  }

  // Markdown / Plain Text fallback
  const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  return {
    format: lower.endsWith(".md") ? "Markdown" : "Plain Text",
    rowCount: lines.length,
    columns: ["line_content"],
    emptyCells: 0,
    previewRows: lines.slice(0, 5).map((line) => ({ line_content: line.slice(0, 120) })),
    warnings,
  };
}

export type ParsedInboundNotice = {
  sender: string | null;
  subject: string | null;
  date: string | null;
  referenceIds: string[];
  amountsDetected: string[];
  urls: string[];
  bodyText: string;
};

/**
 * Deterministic parser for forwarded government emails (.eml), SMS notices, or portal rejection messages.
 */
export function parseInboundNotice(raw: string): ParsedInboundNotice {
  const senderMatch = raw.match(/^From:\s*(.+)$/im);
  const subjectMatch = raw.match(/^Subject:\s*(.+)$/im);
  const dateMatch = raw.match(/^Date:\s*(.+)$/im);

  // Strip raw email headers if an .eml header block is detected
  const headerSplit = raw.split(/\r?\n\r?\n/);
  const hasHeaders = Boolean(senderMatch || subjectMatch || /^MIME-Version:/im.test(raw));
  const bodyText = hasHeaders && headerSplit.length > 1 ? headerSplit.slice(1).join("\n\n").trim() : raw.trim();

  const referenceIds = Array.from(
    new Set(
      raw.match(/\b(?:APP|OID|BDRIS|JNG|REF|TRN|CHALLAN)[-_]?[A-Z0-9]{4,16}\b/gi) ?? []
    )
  ).slice(0, 6);

  const amountsDetected = Array.from(
    new Set(
      raw.match(/(?:BDT|TK|৳)\s?[\d,]+(?:\.\d{1,2})?|[\d,]+(?:\.\d{1,2})?\s?(?:BDT|taka|টাকা)/gi) ?? []
    )
  ).slice(0, 6);

  const urls = Array.from(
    new Set(raw.match(/https?:\/\/[^\s<>"')]+/gi) ?? [])
  ).slice(0, 6);

  return {
    sender: senderMatch?.[1]?.trim() ?? null,
    subject: subjectMatch?.[1]?.trim() ?? null,
    date: dateMatch?.[1]?.trim() ?? null,
    referenceIds,
    amountsDetected,
    urls,
    bodyText,
  };
}
