type ExcelSheet = {
  name: string
  headers: string[]
  rows: Array<Array<string | number | boolean | null | undefined>>
}

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;")
}

function toCell(value: string | number | boolean | null | undefined) {
  const normalized = value == null ? "" : String(value)
  return `<Cell><Data ss:Type="String">${escapeXml(normalized)}</Data></Cell>`
}

function buildSheetXml(sheet: ExcelSheet) {
  const headerXml = `<Row>${sheet.headers.map((header) => toCell(header)).join("")}</Row>`
  const rowsXml = sheet.rows.map((row) => `<Row>${row.map((cell) => toCell(cell)).join("")}</Row>`).join("")
  return `<Worksheet ss:Name="${escapeXml(sheet.name)}"><Table>${headerXml}${rowsXml}</Table></Worksheet>`
}

export function downloadExcelWorkbook(fileName: string, sheets: ExcelSheet[]) {
  const workbookXml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
${sheets.map(buildSheetXml).join("")}
</Workbook>`

  const blob = new Blob([workbookXml], { type: "application/vnd.ms-excel;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName.endsWith(".xls") ? fileName : `${fileName}.xls`
  link.click()
  URL.revokeObjectURL(url)
}

