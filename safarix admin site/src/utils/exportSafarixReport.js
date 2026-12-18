import { downloadPdf } from './pdfExport'

const exportSafarixReport = ({
  title,
  columns,
  rows,
  filters = [],
  summary,
  stripTitlePrefix = true,
}) => {
  const pdfColumns = columns.map((column, index) =>
    typeof column === 'string'
      ? { key: column, label: column }
      : column.label
        ? column
        : { ...column, label: column.key },
  )
  downloadPdf({
    title: stripTitlePrefix ? title.replace(/^\S+ /, '') : title,
    columns: pdfColumns,
    rows,
    filters,
    summary: summary || rows.length + ' records',
  })
}

export default exportSafarixReport
