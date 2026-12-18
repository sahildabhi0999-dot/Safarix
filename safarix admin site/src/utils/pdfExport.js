const clean = (value) =>
  String(value ?? '—')
    .normalize('NFKD')
    .replace(/[₹]/g, 'INR ')
    .replace(/[→]/g, ' to ')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
const text = (x, y, size, value, color = '0.12 0.18 0.28') =>
  `BT /F1 ${size} Tf ${color} rg 1 0 0 1 ${x} ${y} Tm (${clean(value)}) Tj ET\n`
export const downloadPdf = ({ title, columns, rows, filters = [], summary = '' }) => {
  const pageCount = Math.max(1, Math.ceil(rows.length / 32))
  const objects = []
  const add = (value) => {
    objects.push(value)
    return objects.length
  }
  const catalogId = add('')
  const pagesId = add('')
  const fontId = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
  const pageIds = []
  for (let page = 0; page < pageCount; page += 1) {
    let stream = '0.12 0.22 0.42 rg 0 530 842 65 re f\n'
    stream += text(42, 568, 18, 'SAFARIX', '1 1 1')
    stream += text(42, 550, 8, 'SMART BUS MANAGEMENT SYSTEM', '0.85 0.90 1')
    stream += text(42, 506, 15, title)
    stream += text(
      42,
      489,
      8,
      `Generated ${new Date().toLocaleDateString()}${filters.length ? `  |  ${filters.join('  |  ')}` : ''}`,
      '0.38 0.43 0.52',
    )
    if (summary) stream += text(42, 472, 8, summary, '0.22 0.34 0.52')
    const startY = summary ? 445 : 458
    const colWidth = 758 / Math.max(columns.length, 1)
    stream += `0.91 0.94 0.98 rg 42 ${startY - 7} 758 21 re f\n`
    columns.forEach((column, i) => {
      stream += text(46 + i * colWidth, startY, 7, column.label.toUpperCase(), '0.23 0.31 0.46')
    })
    const visibleRows = rows.slice(page * 32, (page + 1) * 32)
    visibleRows.forEach((row, index) => {
      const y = startY - 22 - index * 13
      if (index % 2 === 1) stream += `0.975 0.98 0.99 rg 42 ${y - 4} 758 13 re f\n`
      columns.forEach((column, i) => {
        const value = clean(row[column.key]).slice(0, Math.max(5, Math.floor(colWidth / 4.1)))
        stream += text(46 + i * colWidth, y, 7, value)
      })
    })
    stream += '0.78 0.82 0.88 RG 42 30 m 800 30 l S\n'
    stream += text(
      42,
      16,
      7,
      'SAFARIX  |  Admin Portal  |  Frontend demonstration data',
      '0.43 0.48 0.56',
    )
    stream += text(754, 16, 7, `Page ${page + 1} of ${pageCount}`, '0.43 0.48 0.56')
    const contentId = add(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`)
    const pageId = add(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    )
    pageIds.push(pageId)
  }
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`
  objects[pagesId - 1] =
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object, i) => {
    offsets.push(pdf.length)
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)
    .join(
      '',
    )}trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF`
  const blob = new Blob([pdf], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`
  link.click()
  URL.revokeObjectURL(url)
}
