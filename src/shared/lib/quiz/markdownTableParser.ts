/**
 * [World-Class Markdown Table Parser for Aegis Global Cognitive Infrastructure]
 * Tự động phân tích các khối bảng biểu thống kê Markdown:
 * | Header 1 | Header 2 | ... |
 * | :---     | :---:    | ---: |
 * | Val 1    | Val 2    | ... |
 *
 * Chuyển đổi thành Semantic HTML5 <table> chuẩn NotebookLM:
 * - Giao diện thanh nhã, sáng rõ trên nền giấy A4 (bg-slate-50 header, viền slate-200)
 * - Dịch chuẩn in đậm (**text**), in nghiêng (*text*), gạch chân (<u>), tô sáng (<mark>) bên trong từng ô
 * - Căn lề tự động (text-left, text-center, text-right)
 * - Tay nắm kéo động (.aegis-col-resizer) ở cạnh phải mỗi cột để người dùng tùy chỉnh độ rộng cột
 */

/**
 * Tách các cột trong dòng bảng an toàn, bảo vệ dấu | nằm trong thẻ HTML (<...>) hoặc đứng sau dấu \
 */
export function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells: string[] = [];
  let current = '';
  let inTag = false;
  let tagDepth = 0;
  let inMath = false;
  let inCode = false;
  let inEscape = false;

  for (let i = 0; i < trimmed.length; i++) {
    const char = trimmed[i];

    if (inEscape) {
      current += char;
      inEscape = false;
      continue;
    }

    if (char === '\\') {
      inEscape = true;
      current += char;
      continue;
    }

    if (char === '`' && !inTag && tagDepth === 0) {
      inCode = !inCode;
      current += char;
      continue;
    }

    if (char === '$' && !inTag && tagDepth === 0 && !inCode) {
      inMath = !inMath;
      current += char;
      continue;
    }

    if (char === '<') {
      inTag = true;
      const rest = trimmed.slice(i);
      if (/^<\/[a-zA-Z]/.test(rest)) {
        tagDepth = Math.max(0, tagDepth - 1);
      } else if (/^<[a-zA-Z][^>]*[^\/]>/.test(rest)) {
        tagDepth++;
      }
      current += char;
      continue;
    }

    if (char === '>') {
      inTag = false;
      current += char;
      continue;
    }

    if (char === '|' && !inTag && tagDepth === 0 && !inMath && !inCode) {
      cells.push(current.trim());
      current = '';
      continue;
    }

    current += char;
  }
  cells.push(current.trim());
  return cells;
}

function formatTableCellInline(cell: string): string {
  let out = cell
    // Dọn cặp **** dính liền giữa 2 cụm chữ/toán (thay bằng khoảng trắng để không dính chữ) và ** ** trống
    .replace(/([^\s*])\*\*\*\*([^\s*])/g, '$1 $2')
    .replace(/\*\*\*\*/g, '')
    .replace(/\*\*[ \t]+\*\*/g, ' ');

  // Gộp chuỗi **A** **B** liền kề nhau trong cùng 1 ô (kể cả khi nối qua token code/math)
  let prev = '';
  let guard = 0;
  while (prev !== out && guard < 8) {
    prev = out;
    out = out.replace(/\*\*([^\*\n]+?)\*\*[ \t]+\*\*([^\*\n]+?)\*\*/g, '**$1 $2**');
    guard++;
  }

  return out
    .replace(/\*\*\s*([^\*\n]+?)\s*\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*\s*([^\*\n]+?)\s*\*(?!\*)/g, '<em>$1</em>')
    .replace(/~~([^~\n]+?)~~/g, '<del>$1</del>');
}

export function parseAndTokenizeTables(
  content: string,
  tableTokens: Record<string, string>
): string {
  if (!content || !content.includes('|')) return content;

  let counter = Object.keys(tableTokens).length;
  const lines = content.split(/\r?\n/);
  const resultLines: string[] = [];
  let tableBuffer: string[] = [];

  const flushTable = () => {
    if (tableBuffer.length === 0) return;

    const hasSeparator = tableBuffer.some((l) => /^[ \t]*\|?[ \t]*:?[-]{2,}:?[ \t]*\|/.test(l));
    if (tableBuffer.length >= 2 && hasSeparator) {
      const sepIdx = tableBuffer.findIndex((l) => /^[ \t]*\|?[ \t]*:?[-]{2,}:?[ \t]*\|/.test(l));
      const headerLines = tableBuffer.slice(0, sepIdx);
      const sepLine = tableBuffer[sepIdx];
      const dataLines = tableBuffer.slice(sepIdx + 1);

      const headerCells = headerLines.length > 0 ? splitTableCells(headerLines[0]) : [];
      const alignLine = splitTableCells(sepLine);
      const alignments = alignLine.map((col) => {
        const startsWithColon = col.startsWith(':');
        const endsWithColon = col.endsWith(':');
        if (startsWithColon && endsWithColon) return 'text-center';
        if (endsWithColon) return 'text-right';
        return 'text-left';
      });

      let html =
        '<div class="overflow-x-auto my-3 rounded-xl border border-slate-200 shadow-sm bg-white max-w-full print:overflow-visible print:border-0 print:shadow-none print:my-2">' +
        '<table class="aegis-resizable-table w-full text-xs sm:text-[13px] border-collapse text-slate-800">';

      if (headerCells.length > 0) {
        html += '<thead><tr class="bg-slate-50/95 text-slate-700 font-semibold border-b border-slate-200">';
        headerCells.forEach((cell, idx) => {
          const align = alignments[idx] || 'text-left';
          html +=
            `<th class="relative group px-3.5 py-2.5 border-r border-slate-200/80 last:border-r-0 ${align} align-top select-text min-w-0 break-words [overflow-wrap:anywhere]">` +
            `<span>${formatTableCellInline(cell)}</span>` +
            `<span class="aegis-col-resizer print:hidden" title="Kéo để chỉnh độ rộng cột"></span>` +
            `</th>`;
        });
        html += '</tr></thead>';
      }

      html += '<tbody class="divide-y divide-slate-200/80">';
      dataLines.forEach((dLine, rIdx) => {
        const cells = splitTableCells(dLine);
        const rowBg = rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/45';
        html += `<tr class="${rowBg} hover:bg-sky-50/40 transition-colors">`;
        cells.forEach((cell, idx) => {
          const align = alignments[idx] || 'text-left';
          html += `<td class="px-3.5 py-2.5 border-r border-slate-200/70 last:border-r-0 ${align} align-top text-slate-800 leading-relaxed min-w-0 break-words [overflow-wrap:anywhere]">${formatTableCellInline(cell)}</td>`;
        });
        html += '</tr>';
      });
      html += '</tbody></table></div>';

      // [Nested Token Resolution] Giải mã ngay các token KaTeX/Media/Code nằm bên trong các ô bảng
      for (const [tKey, tVal] of Object.entries(tableTokens)) {
        if (html.includes(tKey)) {
          html = html.split(tKey).join(tVal);
        }
      }

      const token = `__AEGIS_TABLE_TOKEN_${counter++}__`;
      tableTokens[token] = html;
      resultLines.push(token);
    } else {
      resultLines.push(...tableBuffer);
    }
    tableBuffer = [];
  };

  for (const line of lines) {
    if (line.includes('|')) {
      tableBuffer.push(line);
    } else {
      flushTable();
      resultLines.push(line);
    }
  }
  flushTable();

  return resultLines.join('\n');
}
