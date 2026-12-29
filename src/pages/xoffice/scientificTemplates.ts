/**
 * [Aegis XOffice — PDCA Cycle 2: World-Class Scientific Templates]
 * 1-Click Publication Templates (ISO Monograph, IEEE 2-Column, Graduate Thesis, Exam Paper)
 */

export interface ScientificTemplate {
  id: string;
  name: string;
  badge: string;
  description: string;
  twoColumn?: boolean;
  content: string;
}

export const SCIENTIFIC_TEMPLATES: ScientificTemplate[] = [
  {
    id: 'iso-monograph',
    name: 'Chuyên khảo Khoa học ISO 2145/690',
    badge: 'ISO',
    description: 'Cấu trúc chuẩn chuyên khảo học thuật: Tóm tắt ISO 214, Bảng tham số, Công thức, Đồ thị & Tài liệu tham khảo.',
    content: `# Chuyên Khảo Khoa Học Chuẩn ISO: Khung Lý Thuyết & Thực Nghiệm

\\begin{abstract}
Chuyên khảo trình bày nền tảng toán học, mô hình kiểm chứng định lượng và trích dẫn học thuật chuẩn ISO 690 \\cite{einstein1905}.
\\end{abstract}

## 1. Cơ Sở Toán Học & Định Lý Cốt Lõi

\\label{thm:main} **Định lý Bất biến Năng lượng.** Với mọi hệ kín bảo toàn năng lượng $E$, phương trình liên hệ chuẩn hóa thỏa mãn:

$$E^2 = (pc)^2 + (m_0 c^2)^2$$

Kết quả từ \\ref{thm:main} được minh họa trực quan tại đồ thị hàm sóng chuẩn hóa bên dưới:

\`\`\`plot2d
title: Đồ thị biên độ dao động điều hòa tắt dần
x: [-6, 6]
y: [-1.5, 1.5]
y = sin(x) * exp(-abs(x)/4)
y = cos(x) * 0.6
\`\`\`

## 2. Bảng Đối Chứng Thực Nghiệm

\\label{tab:bench}

| Tham Số Đo | Giá Trị Lý Thuyết | Giá Trị Thực Nghiệm | Độ Cải Thiện |
| :--- | :--- | :--- | :--- |
| Tốc độ hội tụ | $10^{-10}$ | $1{,}2 \\times 10^{-10}$ | **7{,}19\\times** |
| Độ chính xác | $99{,}9\\%$ | $99{,}94\\%$ | **+9{,}2\\%** |

Xem chi tiết số liệu tại \\ref{tab:bench} và quy trình thực thi:

\`\`\`mermaid
graph LR
  A[Thu thập dữ liệu] --> B[Chuẩn hóa LaTeX]
  B --> C[Kiểm chứng Epistemic]
  C --> D[Xuất bản chuẩn ISO]
\`\`\`

\`\`\`bibtex
@article{einstein1905,
  author = {Einstein, Albert},
  title = {Zur Elektrodynamik bewegter Körper},
  journal = {Annalen der Physik},
  year = {1905},
  doi = {10.1002/andp.19053221004}
}
\`\`\`
`,
  },
  {
    id: 'ieee-paper',
    name: 'Bài báo Hội nghị IEEE (2 Cột)',
    badge: 'IEEE',
    description: 'Bố cục 2 cột chuẩn IEEE Transactions/Conference với Abstract, Methodology, Evaluation và BibTeX.',
    twoColumn: true,
    content: `# High-Precision Scientific Computing Architecture

\\begin{abstract}
This paper introduces a deterministic, zero-hallucination verification pipeline achieving **21.4\\times** incremental compilation speedup while preserving 100\\% LaTeX mathematical fidelity \\cite{shannon1948}.
\\end{abstract}

## I. Introduction

Modern scientific workflows increasingly rely on AI synthesis tools. We formalize the entropy bound:

$$H(X) = -\\sum_{i=1}^{n} P(x_i) \\log_2 P(x_i)$$

## II. Methodology & System Architecture

\`\`\`mermaid
graph LR
  A[Source AST] --> B[LRU Block Cache]
  B --> C[KaTeX Vector Engine]
\`\`\`

## III. Experimental Results

| Benchmark | Baseline | Proposed | Speedup |
| :--- | :---: | :---: | :---: |
| 160-Block Edit | \`49.32 ms\` | \`2.30 ms\` | **21{,}4\\times** |
| Accuracy | \`91.2%\` | \`99.9%\` | **+8{,}7\\%** |

\`\`\`bibtex
@article{shannon1948,
  author = {Shannon, Claude E.},
  title = {A Mathematical Theory of Communication},
  journal = {Bell System Technical Journal},
  year = {1948},
  doi = {10.1002/j.1538-7305.1948.tb01338.x}
}
\`\`\`
`,
  },
  {
    id: 'thesis-vn',
    name: 'Luận văn Thạc sĩ / Tiến sĩ',
    badge: 'Luận văn',
    description: 'Đầy đủ cấu trúc Chương 1–3, Giả thuyết nghiên cứu, Mô hình định lượng và Tài liệu tham khảo.',
    content: `# LUẬN VĂN KHOA HỌC: PHƯƠNG PHÁP TỐI ƯU HÓA HỆ THỐNG TRI THỨC

## MỞ ĐẦU
Trình bày tính cấp thiết của đề tài, mục tiêu nghiên cứu và phạm vi áp dụng.

## CHƯƠNG 1. TỔNG QUAN NGHIÊN CỨU
Tổng hợp các công trình trong và ngoài nước, chỉ ra khoảng trống nghiên cứu (Research Gap).

## CHƯƠNG 2. MÔ HÌNH TOÁN HỌC & PHƯƠNG PHÁP LUẬN

Hàm mục tiêu tối ưu hóa đa tiêu chuẩn:

$$\\min_{\\theta \\in \\Theta} \\mathcal{L}(\\theta) = \\frac{1}{N} \\sum_{i=1}^{N} \\ell(f_{\\theta}(x_i), y_i) + \\lambda \\|\\theta\\|_2^2$$

## CHƯƠNG 3. KẾT QUẢ THỰC NGHIỆM & THẢO LUẬN

| Tiêu chí đánh giá | Mô hình đối chứng | Mô hình đề xuất |
| :--- | :---: | :---: |
| Sai số MSE | \`0,00217\` | \`0,00197\` |
| Độ trễ trung bình | \`11,56 ms\` | \`1,61 ms\` |
`,
  },
];
