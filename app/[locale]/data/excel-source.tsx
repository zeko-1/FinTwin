"use client";

import { useTranslations } from "next-intl";
import { useRef, useState, type RefObject } from "react";
import {
  ExcelImportError,
  type ExcelImportErrorCode,
  type ExcelRow,
} from "@/modules/inputs/excel-contract";
import { DataIcon } from "./data-icon";

export function ExcelSource({
  active,
  disabled,
  triggerRef,
  onPreview,
  onReadingChange,
}: {
  active: boolean;
  disabled: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onPreview: (fileName: string, rows: ExcelRow[]) => void;
  onReadingChange: (reading: boolean) => void;
}) {
  const t = useTranslations("data.excel");
  const input = useRef<HTMLInputElement>(null);
  const loading = useRef(false);
  const [reading, setReading] = useState(false);
  const [targeted, setTargeted] = useState(false);
  const [error, setError] = useState<ExcelImportErrorCode | "chooseOne" | null>(
    null,
  );

  async function choose(files: FileList | null) {
    if (disabled || loading.current || !files?.length) return;
    if (files.length !== 1) {
      setError("chooseOne");
      return;
    }
    const file = files[0];
    const enteredFromButton = document.activeElement === triggerRef.current;
    loading.current = true;
    setReading(true);
    onReadingChange(true);
    setError(null);
    try {
      const { readExcel } = await import("@/modules/inputs/excel");
      const rows = await readExcel(file);
      onPreview(file.name, rows);
      requestAnimationFrame(() =>
        document.getElementById("excel-preview-heading")?.focus(),
      );
    } catch (failure) {
      setError(failure instanceof ExcelImportError ? failure.code : "format");
      if (enteredFromButton)
        requestAnimationFrame(() => {
          if (document.activeElement === document.body)
            triggerRef.current?.focus();
        });
    } finally {
      loading.current = false;
      setReading(false);
      onReadingChange(false);
    }
  }

  return (
    <div className="data-excel-source">
      <input
        ref={input}
        hidden
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={(event) => {
          void choose(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      <button
        ref={triggerRef}
        className="data-card data-source"
        type="button"
        disabled={disabled || reading}
        aria-pressed={active}
        aria-busy={reading}
        data-targeted={targeted ? "true" : undefined}
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled || reading ? "none" : "copy";
          if (!disabled && !reading) setTargeted(true);
        }}
        onDragLeave={() => setTargeted(false)}
        onDrop={(event) => {
          event.preventDefault();
          setTargeted(false);
          void choose(event.dataTransfer.files);
        }}
      >
        <span className="data-source-icon">
          <DataIcon name="upload" />
        </span>
        <span>
          <strong>{t(reading ? "reading" : "upload")}</strong>
          <span>{t("drop")}</span>
        </span>
      </button>
      {error && (
        <p className="data-notice data-notice-warning" role="alert">
          {t(`errors.${error}`)}
        </p>
      )}
    </div>
  );
}
