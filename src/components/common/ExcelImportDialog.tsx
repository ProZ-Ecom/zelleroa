"use client";

import { useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Download, FileSpreadsheet, Upload } from "lucide-react";
import { readSheet } from "read-excel-file/browser";
import writeExcelFile, { type Feature } from "write-excel-file/browser";
import type { ZodType } from "zod";
import { FormModal } from "@/components/common/FormModal";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/Toast";

const MAX_ROWS = 500;
const MAX_BYTES = 2 * 1024 * 1024;

export interface ReadOnlyLookupConfig {
  /** Key of another column in the same import sheet whose selected value drives the lookup. */
  sourceKey: string;
  /** Exact key -> value pairs written to the hidden _Options sheet for Excel VLOOKUP. */
  entries: Array<{ key: string; value: string }>;
}

export interface EditableFormulaConfig {
  /** Key of another column in the same import sheet used as input for the formula. */
  sourceKey: string;
  /** Builds the Excel formula string (without leading '=') given the source cell reference (e.g. "C2"). */
  buildFormula: (sourceCellRef: string) => string;
}

export interface ImportColumn {
  /** Key used in the row object passed to `schema` / `prepare`. */
  key: string;
  /** Header text in the Excel file (matched ignoring case and spaces). */
  header: string;
  /** Example values shown in the downloadable sample (one per sample row). */
  samples: (string | number)[];
  /** Short guidance shown to the user in the dialog, like a form field's info message. */
  info?: string;
  required?: boolean;
  type?: "text" | "number";
  /** Allowed values rendered as an Excel Data Validation dropdown in the sample file. */
  options?: string[];
  /** When false, Excel shows the dropdown list without blocking custom/comma-separated entries. Defaults to true. */
  dropdownStrict?: boolean;
  /** Renders a locked, formula-driven read-only column in the generated Excel template. */
  readOnlyLookup?: ReadOnlyLookupConfig;
  /** Pre-fills an editable formula across rows 2..501 while keeping cells unlocked. */
  editableFormula?: EditableFormulaConfig;
}

interface ExcelImportDialogProps {
  open: boolean;
  onClose: () => void;
  /** e.g. "Brands" */
  title: string;
  /** File name for the sample download, without extension. */
  sampleFileName: string;
  columns: ImportColumn[];
  /** Validates one row (after `prepare`). The parsed output is sent to `createRow`. */
  schema: ZodType;
  /** Optional step to turn raw cell values into the shape `schema` expects (lookups, defaults). */
  prepare?: (row: Record<string, unknown>) => Record<string, unknown> | { error: string };
  createRow: (payload: Record<string, unknown>) => Promise<unknown>;
  onImported: () => void;
  /** Extra guidance shown under the sample button, e.g. allowed values. */
  hint?: string;
  /**
   * Shown as a highlighted notice before the upload steps and again in the result summary.
   * Use it where an image belongs on the record but cannot travel in a spreadsheet, so the
   * user knows the import leaves something for them to finish.
   */
  imageNotice?: string;
  /** Disable sample download briefly while dropdown options are still loading. */
  sampleLoading?: boolean;
  /** Optional UI rendered above Step 1 (e.g. a selector scoping sample & upload). */
  beforeStepOne?: ReactNode;
  /** Disable sample download until prerequisites (e.g. selecting a Product) are met. */
  sampleDisabled?: boolean;
  /** Disable file upload until prerequisites are met. */
  uploadDisabled?: boolean;
  /** Changing this value clears any previously loaded file and preview rows. */
  resetKey?: string;
}

type RowStatus = "valid" | "invalid" | "created" | "failed";

interface PreviewRow {
  line: number;
  values: Record<string, unknown>;
  payload?: Record<string, unknown>;
  status: RowStatus;
  message?: string;
}

const norm = (v: unknown) => String(v ?? "").toLowerCase().replace(/\s+/g, "");

function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : "Failed";
}

function toExcelCol(columnIndex: number): string {
  let index = columnIndex;
  let col = "";
  while (index >= 0) {
    col = String.fromCharCode(65 + (index % 26)) + col;
    index = Math.floor(index / 26) - 1;
  }
  return col;
}

function toSafeSheetName(name: string): string {
  return (
    name
      .replace(/[:\\/?*\[\]]/g, " ")
      .trim()
      .slice(0, 31) || "Data"
  );
}

const OPTIONS_SHEET_NAME = "_Options";

const OPTIONS_NAME_PREFIX = "OptList_";

function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

interface FormulaColumnCache {
  colIndex: number;
  cachedByRow: Map<number, string>;
}

interface SheetEnhanceConfig {
  dropdowns: Array<{ colIndex: number; count: number; strict?: boolean }>;
  readOnlyColIndices: number[];
  formulaColumns: FormulaColumnCache[];
  hasHiddenOptionsSheet: boolean;
}

function buildWorkbookFeature(config: SheetEnhanceConfig): Feature<File | Blob | ArrayBuffer> {
  const { dropdowns, readOnlyColIndices, formulaColumns, hasHiddenOptionsSheet } = config;

  return {
    files: {
      transform: {
        "xl/workbook.xml": {
          transformElementAttributes(tagName, attributes, index) {
            if (hasHiddenOptionsSheet && tagName === "sheet" && index === 1) {
              return { ...attributes, state: "hidden" };
            }
            return attributes;
          },
          transform(xml) {
            const defs = dropdowns
              .map(({ count }, optIdx) => {
                if (count <= 0) return "";
                const optCol = toExcelCol(optIdx);
                return `<definedName name="${OPTIONS_NAME_PREFIX}${optIdx}">'${OPTIONS_SHEET_NAME}'!$${optCol}$2:$${optCol}$${count + 1}</definedName>`;
              })
              .filter(Boolean);
            if (defs.length === 0) return xml;
            const block = `<definedNames>${defs.join("")}</definedNames>`;
            if (xml.includes("<definedNames/>")) {
              return xml.replace("<definedNames/>", block);
            }
            return xml.replace(
              /<\/sheets>/,
              `</sheets>${block}`
            );
          },
        },
        "xl/worksheets/sheet{id}.xml": {
          transform(xml, _sheetOptions, { sheetIndex }) {
            if (sheetIndex !== 0) return xml;
            let nextXml = xml;

            // Inject cached <v> string values and t="str" for all formula columns (read-only & editable).
            for (const fc of formulaColumns) {
              const colLetter = toExcelCol(fc.colIndex);
              const formulaCellRegex = new RegExp(
                `<c r="${colLetter}(\\d+)"([^>]*)><f>([\\s\\S]*?)<\\/f><\\/c>`,
                "g"
              );
              nextXml = nextXml.replace(
                formulaCellRegex,
                (_m, rowStr: string, attrs: string, formulaXml: string) => {
                  const cached = fc.cachedByRow.get(Number(rowStr)) ?? "";
                  const hasType = /\bt="/.test(attrs);
                  const nextAttrs = hasType ? attrs : `${attrs} t="str"`;
                  return `<c r="${colLetter}${rowStr}"${nextAttrs}><f>${formulaXml}</f><v>${escapeXmlText(cached)}</v></c>`;
                }
              );
            }

            const dropdownRules = dropdowns
              .map(({ colIndex, count, strict }, optIdx) => {
                if (count <= 0) return "";
                const targetCol = toExcelCol(colIndex);
                const sqref = `${targetCol}2:${targetCol}${MAX_ROWS + 1}`;
                const showErrAttr =
                  strict === false ? "" : ' showErrorMessage="1"';
                return `<dataValidation type="list" allowBlank="1"${showErrAttr} sqref="${sqref}"><formula1>${OPTIONS_NAME_PREFIX}${optIdx}</formula1></dataValidation>`;
              })
              .filter(Boolean);

            // Enforce read-only auto-filled columns via strict custom validation (without sheetProtection so users can freely delete/insert rows and columns).
            const readOnlyRules = readOnlyColIndices.map((colIndex) => {
              const targetCol = toExcelCol(colIndex);
              const sqref = `${targetCol}2:${targetCol}${MAX_ROWS + 1}`;
              return `<dataValidation type="custom" errorStyle="stop" allowBlank="0" showErrorMessage="1" errorTitle="Read-only Field" error="This field is auto-filled and cannot be edited manually." sqref="${sqref}"><formula1>FALSE</formula1></dataValidation>`;
            });

            const rules = [...dropdownRules, ...readOnlyRules];

            if (rules.length > 0) {
              const block = `<dataValidations count="${rules.length}">${rules.join("")}</dataValidations>`;
              nextXml = nextXml.replace(
                /(<(?:pageMargins|pageSetup|drawing)\b|<\/worksheet>)/,
                `${block}$1`
              );
            }

            return nextXml;
          },
        },
      },
    },
  };
}

export function ExcelImportDialog({
  open,
  onClose,
  title,
  sampleFileName,
  columns,
  schema,
  prepare,
  createRow,
  onImported,
  hint,
  imageNotice,
  sampleLoading = false,
  beforeStepOne,
  sampleDisabled = false,
  uploadDisabled = false,
  resetKey,
}: ExcelImportDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploadSession, setUploadSession] = useState<{
    key: string | undefined;
    fileName: string;
    rows: PreviewRow[];
    finished: boolean;
  }>({
    key: resetKey,
    fileName: "",
    rows: [],
    finished: false,
  });
  const [importing, setImporting] = useState(false);

  const fileName = uploadSession.key === resetKey ? uploadSession.fileName : "";
  const rows = uploadSession.key === resetKey ? uploadSession.rows : [];
  const finished = uploadSession.key === resetKey ? uploadSession.finished : false;

  const reset = () => {
    setUploadSession({
      key: resetKey,
      fileName: "",
      rows: [],
      finished: false,
    });
    setImporting(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const close = () => {
    if (importing) return;
    reset();
    onClose();
  };

  const downloadSample = async () => {
    const sampleCount = Math.max(0, ...columns.map((c) => c.samples.length));

    const dropdownColumns = columns
      .map((c, colIndex) => ({
        colIndex,
        header: c.header,
        strict: c.dropdownStrict !== false,
        values: Array.from(
          new Set((c.options ?? []).map((opt) => opt.trim()).filter(Boolean))
        ),
      }))
      .filter((entry) => entry.values.length > 0);

    // Map any read-only formula lookup columns to hidden _Options lookup pairs placed after dropdown columns.
    let nextLookupOptCol = dropdownColumns.length;
    const lookupConfigs = columns
      .map((c, colIndex) => {
        if (!c.readOnlyLookup) return null;
        const sourceColIndex = columns.findIndex(
          (col) => col.key === c.readOnlyLookup?.sourceKey
        );
        if (sourceColIndex < 0) return null;
        const entries = c.readOnlyLookup.entries.filter(
          (e) => e.key.trim() !== ""
        );
        const optKeyCol = nextLookupOptCol;
        const optValCol = nextLookupOptCol + 1;
        nextLookupOptCol += 2;

        const cachedByRow = new Map<number, string>();
        for (let r = 0; r < sampleCount; r++) {
          const sampleVal = c.samples[r];
          if (sampleVal !== undefined && sampleVal !== null) {
            cachedByRow.set(r + 2, String(sampleVal));
          }
        }

        return {
          colIndex,
          header: c.header,
          sourceColIndex,
          optKeyCol,
          optValCol,
          entries,
          cachedByRow,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    const lookupByColIndex = new Map(lookupConfigs.map((cfg) => [cfg.colIndex, cfg]));

    const editableFormulaConfigs = columns
      .map((c, colIndex) => {
        if (!c.editableFormula || lookupByColIndex.has(colIndex)) return null;
        const sourceColIndex = columns.findIndex(
          (col) => col.key === c.editableFormula?.sourceKey
        );
        if (sourceColIndex < 0) return null;

        const cachedByRow = new Map<number, string>();
        for (let r = 0; r < sampleCount; r++) {
          const sampleVal = c.samples[r];
          if (sampleVal !== undefined && sampleVal !== null) {
            cachedByRow.set(r + 2, String(sampleVal));
          }
        }

        return {
          colIndex,
          sourceColIndex,
          buildFormula: c.editableFormula.buildFormula,
          cachedByRow,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    const editableFormulaByColIndex = new Map(
      editableFormulaConfigs.map((cfg) => [cfg.colIndex, cfg])
    );
    const hasFormulas = lookupConfigs.length > 0 || editableFormulaConfigs.length > 0;

    const headerRow = columns.map((c) => ({
      value: c.required ? `${c.header} *` : c.header,
      fontWeight: "bold" as const,
    }));

    const totalDataRows = hasFormulas ? MAX_ROWS : sampleCount;

    const body = Array.from({ length: totalDataRows }, (_, i) => {
      const excelRow = i + 2;
      return columns.map((c, colIndex) => {
        const lookup = lookupByColIndex.get(colIndex);
        if (lookup) {
          if (lookup.entries.length === 0) {
            return null;
          }
          const srcCol = toExcelCol(lookup.sourceColIndex);
          const keyCol = toExcelCol(lookup.optKeyCol);
          const valCol = toExcelCol(lookup.optValCol);
          const lastRow = lookup.entries.length + 1;
          const formula = `IF(${srcCol}${excelRow}="","",IFERROR(VLOOKUP(${srcCol}${excelRow},'${OPTIONS_SHEET_NAME}'!$${keyCol}$2:$${valCol}$${lastRow},2,FALSE),""))`;
          return {
            type: "Formula" as const,
            value: formula,
          };
        }
        const editableFormula = editableFormulaByColIndex.get(colIndex);
        if (editableFormula) {
          const srcRef = `${toExcelCol(editableFormula.sourceColIndex)}${excelRow}`;
          return {
            type: "Formula" as const,
            value: editableFormula.buildFormula(srcRef),
          };
        }
        const v = i < sampleCount ? c.samples[i] : undefined;
        return v === undefined ? null : { value: v };
      });
    });

    const mainSheetData = [headerRow, ...body];
    const hasOptionsSheet = dropdownColumns.length > 0 || lookupConfigs.length > 0;
    const allFormulaColumns: FormulaColumnCache[] = [
      ...lookupConfigs.map((l) => ({ colIndex: l.colIndex, cachedByRow: l.cachedByRow })),
      ...editableFormulaConfigs.map((f) => ({ colIndex: f.colIndex, cachedByRow: f.cachedByRow })),
    ];
    if (!hasOptionsSheet && allFormulaColumns.length === 0) {
      await writeExcelFile(mainSheetData as never).toFile(`${sampleFileName}-sample.xlsx`);
      return;
    }

    if (!hasOptionsSheet) {
      const formulaOnlyFeature = buildWorkbookFeature({
        dropdowns: [],
        readOnlyColIndices: [],
        formulaColumns: allFormulaColumns,
        hasHiddenOptionsSheet: false,
      });
      await writeExcelFile(
        [
          {
            sheet: toSafeSheetName(title),
            data: mainSheetData as never,
            columns: columns.map((c) => ({ width: Math.max(c.header.length + 6, 22) })),
          },
        ],
        { features: [formulaOnlyFeature] }
      ).toFile(`${sampleFileName}-sample.xlsx`);
      return;
    }

    const maxOptions = Math.max(
      0,
      ...dropdownColumns.map((d) => d.values.length),
      ...lookupConfigs.map((l) => l.entries.length)
    );
    const optionsHeader = [
      ...dropdownColumns.map((d) => ({
        value: d.header,
        fontWeight: "bold" as const,
      })),
      ...lookupConfigs.flatMap((l) => [
        { value: `${l.header} Key`, fontWeight: "bold" as const },
        { value: l.header, fontWeight: "bold" as const },
      ]),
    ];
    const optionsBody = Array.from({ length: maxOptions }, (_, rowIdx) => [
      ...dropdownColumns.map((d) => {
        const v = d.values[rowIdx];
        return v === undefined ? null : { value: v };
      }),
      ...lookupConfigs.flatMap((l) => {
        const entry = l.entries[rowIdx];
        return entry
          ? [{ value: entry.key }, { value: entry.value }]
          : [null, null];
      }),
    ]);

    const feature = buildWorkbookFeature({
      dropdowns: dropdownColumns.map((d) => ({
        colIndex: d.colIndex,
        count: d.values.length,
        strict: d.strict,
      })),
      readOnlyColIndices: lookupConfigs.map((l) => l.colIndex),
      formulaColumns: allFormulaColumns,
      hasHiddenOptionsSheet: true,
    });

    await writeExcelFile(
      [
        {
          sheet: toSafeSheetName(title),
          data: mainSheetData as never,
          columns: columns.map((c) => ({ width: Math.max(c.header.length + 6, 22) })),
        },
        {
          sheet: OPTIONS_SHEET_NAME,
          data: [optionsHeader, ...optionsBody] as never,
        },
      ],
      { features: [feature] }
    ).toFile(`${sampleFileName}-sample.xlsx`);
  };

  const handleFile = async (file: File) => {
    reset();
    if (!/\.xlsx$/i.test(file.name)) return toast.error("Invalid file", "Upload an .xlsx Excel file");
    if (file.size > MAX_BYTES) return toast.error("File too large", "Maximum size is 2 MB");

    let sheet: unknown[][];
    try {
      sheet = (await readSheet(file)) as unknown[][];
    } catch {
      return toast.error("Could not read file", "Save it as .xlsx and try again");
    }

    const header = sheet[0] ?? [];
    const colIndex = columns.map((c) =>
      header.findIndex((h) => norm(h).replace(/\*$/, "") === norm(c.header))
    );
    const missing = columns.filter((c, i) => c.required && colIndex[i] < 0);
    if (missing.length > 0) {
      return toast.error("Columns missing", missing.map((c) => c.header).join(", "));
    }

    const body = sheet.slice(1).filter((r) => r.some((cell) => cell !== null && cell !== ""));
    if (body.length === 0) return toast.error("No data", "The file has no rows below the header");
    if (body.length > MAX_ROWS) return toast.error("Too many rows", `Maximum ${MAX_ROWS} rows per upload`);

    const parsed = body.map((r, i): PreviewRow => {
      const values: Record<string, unknown> = {};
      columns.forEach((c, ci) => {
        const raw = colIndex[ci] >= 0 ? r[colIndex[ci]] : undefined;
        if (raw === null || raw === undefined || raw === "") {
          values[c.key] = undefined;
        } else if (c.type === "number") {
          values[c.key] = Number(raw);
        } else if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
          values[c.key] = raw.toISOString().slice(0, 10);
        } else {
          values[c.key] = String(raw).trim();
        }
      });

      const prepared = prepare ? prepare(values) : values;
      if ("error" in prepared && typeof prepared.error === "string") {
        return { line: i + 2, values, status: "invalid", message: prepared.error };
      }
      const result = schema.safeParse(prepared);
      if (!result.success) {
        return {
          line: i + 2,
          values,
          status: "invalid",
          message: result.error.issues[0]?.message ?? "Invalid row",
        };
      }
      return { line: i + 2, values, payload: result.data as Record<string, unknown>, status: "valid" };
    });

    setUploadSession({
      key: resetKey,
      fileName: file.name,
      rows: parsed,
      finished: false,
    });
  };

  const validCount = rows.filter((r) => r.status === "valid").length;
  const createdCount = rows.filter((r) => r.status === "created").length;
  const failedCount = rows.filter((r) => r.status === "invalid" || r.status === "failed").length;

  const runImport = async () => {
    setImporting(true);
    const next = [...rows];
    for (let i = 0; i < next.length; i++) {
      const row = next[i];
      if (row.status !== "valid" || !row.payload) continue;
      try {
        await createRow(row.payload);
        next[i] = { ...row, status: "created" };
      } catch (err) {
        next[i] = { ...row, status: "failed", message: errorMessage(err) };
      }
      setUploadSession({
        key: resetKey,
        fileName,
        rows: [...next],
        finished: false,
      });
    }
    setImporting(false);
    setUploadSession({
      key: resetKey,
      fileName,
      rows: [...next],
      finished: true,
    });
    const created = next.filter((r) => r.status === "created").length;
    if (created > 0) {
      toast.success("Import complete", `${created} ${title.toLowerCase()} added.`);
      onImported();
    }
  };

  return (
    <FormModal
      open={open}
      onClose={close}
      title={`Import ${title}`}
      description="Upload an Excel (.xlsx) file to add many records at once"
      size="xl"
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={importing}>
            {finished ? "Close" : "Cancel"}
          </Button>
          {!finished && rows.length > 0 && (
            <Button
              onClick={runImport}
              disabled={importing || validCount === 0}
              className="bg-theme-primary hover:bg-theme-primary-hover text-white"
            >
              {importing ? "Importing…" : `Import ${validCount} valid row${validCount === 1 ? "" : "s"}`}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {imageNotice && (
          <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{imageNotice}</p>
          </div>
        )}

        {beforeStepOne}

        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-[var(--color-neutral-300)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-[var(--color-neutral-600)]">
            <p className="font-medium text-[var(--color-neutral-900)]">1. Download the sample file</p>
            <p>Fill it in with your data. Columns marked * are required.</p>
            {hint && <p className="mt-1 text-xs">{hint}</p>}
            <ul className="mt-2 space-y-0.5 text-xs">
              {columns.map((c) => (
                <li key={c.key}>
                  <span className="font-medium text-[var(--color-neutral-800)]">
                    {c.header}
                    {c.required ? " *" : ""}:
                  </span>{" "}
                  {c.info ?? (c.required ? "Required" : "Optional")}
                </li>
              ))}
            </ul>
          </div>
          <Button
            variant="outline"
            onClick={downloadSample}
            disabled={importing || sampleLoading || sampleDisabled}
            className="shrink-0"
          >
            <Download className="mr-2 h-4 w-4" />
            {sampleLoading ? "Loading options…" : "Download sample"}
          </Button>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-[var(--color-neutral-300)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-[var(--color-neutral-600)]">
            <p className="font-medium text-[var(--color-neutral-900)]">2. Upload your file</p>
            <p className="flex items-center gap-1">
              {fileName ? (
                <>
                  <FileSpreadsheet className="h-4 w-4" /> {fileName}
                </>
              ) : (
                `.xlsx, up to ${MAX_ROWS} rows`
              )}
            </p>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
            }}
          />
          <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={importing || uploadDisabled} className="shrink-0">
            <Upload className="mr-2 h-4 w-4" />
            {fileName ? "Choose another" : "Choose file"}
          </Button>
        </div>

        {rows.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm text-[var(--color-neutral-700)]">
              {finished
                ? `${createdCount} added, ${failedCount} not added`
                : `${validCount} ready to import, ${failedCount} with errors (skipped)`}
            </p>
            {finished && imageNotice && createdCount > 0 && (
              <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{imageNotice}</p>
              </div>
            )}
            <div className="max-h-72 overflow-auto rounded-xl border border-[var(--color-neutral-200)]">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-[var(--color-neutral-50)] text-xs text-[var(--color-neutral-600)]">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    {columns.map((c) => (
                      <th key={c.key} className="px-3 py-2">
                        {c.header}
                      </th>
                    ))}
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.line} className="border-t border-[var(--color-neutral-100)]">
                      <td className="px-3 py-2 text-[var(--color-neutral-500)]">{r.line}</td>
                      {columns.map((c) => (
                        <td key={c.key} className="px-3 py-2">
                          {r.values[c.key] === undefined ? "—" : String(r.values[c.key])}
                        </td>
                      ))}
                      <td className="px-3 py-2">
                        {r.status === "valid" && <span className="text-[var(--color-neutral-500)]">Ready</span>}
                        {r.status === "created" && <span className="text-[var(--color-success-700)]">Added</span>}
                        {(r.status === "invalid" || r.status === "failed") && (
                          <span className="text-[var(--color-error-600)]">{r.message}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </FormModal>
  );
}
