import { describe, expect, it } from "vitest";

import { monthRange } from "@/lib/format/datetime";
import { ApiError } from "@/lib/http/api-error";
import { exportDatasets, exportDatasetsFor, isExportDataset } from "@/modules/exports/catalog";
import { csvCell, csvDateTime, isCsvDelimiter, toCsv } from "@/modules/exports/csv";
import { currentCampusMonth, parseExportPeriod } from "@/modules/exports/period";

function periodError(params: Record<string, string>, now = new Date("2026-10-09T03:00:00Z")) {
  try {
    parseExportPeriod(new URLSearchParams(params), now);
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error("Rentang diterima");
}

describe("CSV ekspor", () => {
  it("menulis BOM, baris CRLF, dan titik koma sebagai pemisah bawaan", () => {
    expect(toCsv(["Nomor", "Judul"], [["SPK-1", "AC bocor"], ["SPK-2", null]]))
      .toBe("﻿Nomor;Judul\r\nSPK-1;AC bocor\r\nSPK-2;\r\n");
    expect(toCsv(["Nomor", "Judul"], [])).toBe("﻿Nomor;Judul\r\n");
  });

  it("mengutip sel yang memuat pemisah, tanda kutip, atau baris baru", () => {
    expect(toCsv(["a"], [["x;y"], ["kata \"kutip\""], ["baris\nbaru"], ["koma, saja"]]))
      .toBe("﻿a\r\n\"x;y\"\r\n\"kata \"\"kutip\"\"\"\r\n\"baris\nbaru\"\r\nkoma, saja\r\n");
    expect(toCsv(["a", "b"], [["koma, saja", "x;y"]], "comma")).toBe("﻿a,b\r\n\"koma, saja\",x;y\r\n");
  });

  it("menetralkan teks yang akan dijalankan spreadsheet sebagai rumus", () => {
    expect(csvCell("=HYPERLINK(\"http://contoh\")", ";")).toBe("\"'=HYPERLINK(\"\"http://contoh\"\")\"");
    expect(csvCell("+62 812 0000", ";")).toBe("'+62 812 0000");
    expect(csvCell("-1+1", ";")).toBe("'-1+1");
    expect(csvCell("@SUM(A1)", ";")).toBe("'@SUM(A1)");
    expect(csvCell("\tcmd", ";")).toBe("'\tcmd");
    expect(csvCell("Suhu = 30", ";")).toBe("Suhu = 30");
    // Numbers stay numbers so spreadsheets can sum them.
    expect(csvCell(-5, ";")).toBe("-5");
  });

  it("menulis waktu kampus, Ya/Tidak, angka, dan sel kosong", () => {
    expect(csvDateTime(new Date("2026-10-09T01:30:00Z"))).toBe("2026-10-09 08:30");
    expect(csvCell(new Date("2026-10-09T17:05:00Z"), ";")).toBe("2026-10-10 00:05");
    expect(csvCell(true, ";")).toBe("Ya");
    expect(csvCell(false, ";")).toBe("Tidak");
    expect(csvCell(0, ";")).toBe("0");
    expect(csvCell(null, ";")).toBe("");
    expect(csvCell(undefined, ";")).toBe("");
    expect(isCsvDelimiter("comma")).toBe(true);
    expect(isCsvDelimiter("tab")).toBe(false);
    expect(isCsvDelimiter("toString")).toBe(false);
  });
});

describe("rentang ekspor", () => {
  it("memakai bulan kampus berjalan bila tanggal tidak diisi", () => {
    // 00.30 WIB on 1 November is already November on campus, while UTC still reads 31 October.
    expect(currentCampusMonth(new Date("2026-10-31T15:00:00Z"))).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(currentCampusMonth(new Date("2026-10-31T17:30:00Z"))).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(parseExportPeriod(new URLSearchParams(), new Date("2026-10-09T03:00:00Z"))).toEqual({
      from: "2026-10-01",
      to: "2026-10-31",
      startsAt: "2026-09-30T17:00:00.000Z",
      endsAt: "2026-10-31T17:00:00.000Z",
    });
  });

  it("menerima satu hari dan rentang tepat 366 hari", () => {
    expect(parseExportPeriod(new URLSearchParams({ from: "2026-10-09", to: "2026-10-09" }))).toEqual(expect.objectContaining({
      startsAt: "2026-10-08T17:00:00.000Z", endsAt: "2026-10-09T17:00:00.000Z",
    }));
    expect(parseExportPeriod(new URLSearchParams({ from: "2028-01-01", to: "2028-12-31" })).to).toBe("2028-12-31");
  });

  it("menolak tanggal yang tidak ada, urutan terbalik, dan rentang lebih dari 366 hari", () => {
    const invalid = periodError({ from: "2026-02-30", to: "kemarin" });
    expect(invalid.status).toBe(422);
    expect(invalid.fieldErrors).toEqual({ from: ["Tanggal awal tidak valid."], to: ["Tanggal akhir tidak valid."] });
    expect(periodError({ from: "2026-10-10", to: "2026-10-09" }).message)
      .toBe("Tanggal akhir harus sama dengan atau setelah tanggal awal.");
    expect(periodError({ from: "2026-01-01", to: "2027-01-02" }).message).toBe("Rentang ekspor paling lama 366 hari.");
  });

  it("menghitung bulan lalu dan bulan depan melewati pergantian tahun dan Februari kabisat", () => {
    expect(monthRange("2027-01-15", -1)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(monthRange("2026-12-31", 1)).toEqual({ from: "2027-01-01", to: "2027-01-31" });
    expect(monthRange("2028-03-31", -1)).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(monthRange("2026-03-01", -1)).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
});

describe("katalog ekspor", () => {
  it("membatasi setiap jenis ekspor pada peran yang menjalankan layanannya", () => {
    expect(exportDatasetsFor("COORDINATOR")).toEqual(["tickets"]);
    expect(exportDatasetsFor("ADMIN")).toEqual(["bookings", "loans", "activity"]);
    expect(exportDatasetsFor("REPORTER")).toEqual([]);
    expect(exportDatasetsFor("TECHNICIAN")).toEqual([]);
    expect(isExportDataset("loans")).toBe(true);
    expect(isExportDataset("users")).toBe(false);
    expect(isExportDataset("constructor")).toBe(false);
  });

  it("menambah kolom laporan di akhir agar posisi kolom lama tetap", () => {
    const columns = exportDatasets.tickets.columns;
    expect(columns.indexOf("Nomor laporan")).toBe(0);
    expect(columns.indexOf("Penilaian (1-5)")).toBe(19);
    expect(columns.slice(-2)).toEqual(["Duplikat dari", "Jumlah duplikat"]);
  });

  it("memberi setiap kolom nama yang unik", () => {
    for (const dataset of Object.values(exportDatasets)) {
      expect(new Set(dataset.columns).size).toBe(dataset.columns.length);
    }
  });
});
