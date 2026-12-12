function staffNameLabel(value) {
  const full = String(value || 'Nama belum tersedia').trim();
  const suffix = full.endsWith(' (i)') ? ' (i)' : '';
  const name = suffix ? full.slice(0, -4) : full;
  const words = name.split(/\s+/);
  const short =
    words.length > 2
      ? [words[0], ...words.slice(1, -1).map(w => w[0]), words.at(-1)].join(' ') + suffix
      : full;
  const esc = text =>
    text
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  return (
    '<span class="staff-name" title="' +
    esc(full) +
    '" data-short="' +
    esc(short) +
    '">' +
    esc(full) +
    '</span>'
  );
}

const staffNameObserver =
  typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver(entries => {
        for (const {target, contentRect} of entries) {
          const probe = document.createRange();
          probe.selectNodeContents(target);
          target.classList.remove('short-name');
          target.classList.toggle(
            'short-name',
            target.dataset.short !== target.title &&
              probe.getBoundingClientRect().width > contentRect.width + 1,
          );
        }
      });
new MutationObserver(changes => {
  for (const change of changes)
    for (const node of change.addedNodes) {
      if (node.nodeType !== 1) continue;
      node.querySelectorAll('.staff-name').forEach(label => staffNameObserver?.observe(label));
    }
}).observe(document.querySelector('#maker'), {childList: true, subtree: true});

function staffGroup(category) {
  if (category === 'Kantor' || category === 'Office') return 'Office';
  if (category === 'Internship') return 'Internship';
  if (category?.startsWith('Villa') || category === 'Tuan rumah') return 'Tuan rumah';
  return 'Lainnya';
}

const officeCollator = new Intl.Collator('id', {numeric: true, sensitivity: 'base'});
function prepareHeaders(table) {
  if (table.hasAttribute('data-no-auto-sort')) return;
  const headers = Array.from(table.rows[0]?.cells || []);
  headers.forEach((cell, column) => {
    if (cell.tagName !== 'TH' || cell.querySelector('button')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'text-button';
    button.textContent = cell.textContent + ' ↕';
    cell.replaceChildren(button);
    button.onclick = () => {
      const descending = cell.getAttribute('aria-sort') === 'ascending';
      headers.forEach(header => header.removeAttribute('aria-sort'));
      cell.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
      const body = table.tBodies[0];
      if (!body) return;
      const value = row =>
        row.cells[column]?.dataset.sort || row.cells[column]?.textContent.trim() || '';
      const rows = Array.from(body.rows).filter(row => !row.querySelector('th'));
      rows.sort((a, b) => officeCollator.compare(value(a), value(b)) * (descending ? -1 : 1));
      body.append(...rows);
    };
  });
}
new MutationObserver(changes => {
  for (const change of changes)
    for (const node of change.addedNodes) {
      if (!(node instanceof Element)) continue;
      if (node.matches('table')) prepareHeaders(node);
      node.querySelectorAll('table').forEach(prepareHeaders);
    }
}).observe(document.querySelector('#maker'), {childList: true, subtree: true});

function bindDirectoryExport() {
  const rows = () =>
    Array.from(document.querySelector('.employee-table').rows)
      .filter(row => row.cells.length > 1)
      .map(row =>
        Array.from(row.cells)
          .slice(0, -1)
          .map(cell => cell.textContent.replace(' ↕', '').trim()),
      );
  const escape = value =>
    value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  async function load(name, globalName) {
    if (window[globalName]) return window[globalName];
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/office-export/' + name + '.min.js';
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    return window[globalName];
  }
  function download(blob, filename) {
    const url = URL.createObjectURL(blob),
      link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  document.querySelector('#export-excel').onclick = async () => {
    const Zip = await load('jszip', 'JSZip'),
      zip = new Zip();
    const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const relationships = (id, type, target) =>
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="' +
      id +
      '" Type="' +
      rel +
      '/' +
      type +
      '" Target="' +
      target +
      '"/></Relationships>';
    zip.file(
      '[Content_Types].xml',
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    );
    zip.file('_rels/.rels', relationships('rId1', 'officeDocument', 'xl/workbook.xml'));
    zip.file(
      'xl/_rels/workbook.xml.rels',
      relationships('rId1', 'worksheet', 'worksheets/sheet1.xml'),
    );
    zip.file(
      'xl/workbook.xml',
      '<workbook xmlns="' +
        ns +
        '" xmlns:r="' +
        rel +
        '"><sheets><sheet name="Karyawan" sheetId="1" r:id="rId1"/></sheets></workbook>',
    );
    const data = rows();
    const content = data
      .map(
        (row, i) =>
          '<row r="' +
          (i + 1) +
          '">' +
          row
            .map(
              (v, j) =>
                '<c r="' +
                String.fromCharCode(65 + j) +
                (i + 1) +
                '" t="inlineStr"><is><t>' +
                escape(v) +
                '</t></is></c>',
            )
            .join('') +
          '</row>',
      )
      .join('');
    zip.file(
      'xl/worksheets/sheet1.xml',
      '<worksheet xmlns="' +
        ns +
        '"><cols><col min="1" max="5" width="32" customWidth="1"/></cols><sheetData>' +
        content +
        '</sheetData><autoFilter ref="A1:E' +
        data.length +
        '"/></worksheet>',
    );
    download(await zip.generateAsync({type: 'blob'}), 'Daftar-Karyawan.xlsx');
  };
  document.querySelector('#export-pdf').onclick = async () => {
    const {PDFDocument, StandardFonts} = await load('pdf-lib', 'PDFLib');
    const doc = await PDFDocument.create(),
      font = await doc.embedFont(StandardFonts.Helvetica);
    const data = rows(),
      header = data.shift(),
      columns = [30, 250, 340, 575, 720];
    let page, y;
    function line(row) {
      row.forEach((cell, i) => page.drawText(cell, {x: columns[i], y, size: 10, font}));
      y -= 20;
    }
    function startPage() {
      page = doc.addPage([842, 595]);
      y = 552;
      page.drawText('Daftar Karyawan UVI', {x: 30, y, size: 18, font});
      y -= 32;
      line(header);
    }
    startPage();
    for (const row of data) {
      if (y < 35) startPage();
      line(row);
    }
    download(new Blob([await doc.save()], {type: 'application/pdf'}), 'Daftar-Karyawan.pdf');
  };
}

function mountStaffFilters(table, search) {
  if (!table) return;
  const rows = [...table.querySelectorAll('tbody tr[data-staff]')];
  const categories = ['Office', 'Tuan rumah', 'Internship'];
  if (rows.some(row => row.dataset.staff === 'Lainnya')) categories.push('Lainnya');
  let selected =
    categories.find(group => rows.some(row => row.dataset.staff === group)) || 'Office';
  const bar = document.createElement('div');
  bar.className = 'staff-categories';
  bar.setAttribute('aria-label', 'Kategori pegawai');
  const count = document.createElement('small');
  count.setAttribute('role', 'status');
  function update() {
    let visible = 0;
    for (const row of rows) {
      row.hidden =
        row.dataset.staff !== selected ||
        !row.textContent.toLowerCase().includes((search?.value || '').toLowerCase());
      if (!row.hidden) visible++;
    }
    for (const button of bar.children)
      button.setAttribute('aria-pressed', String(button.textContent === selected));
    count.textContent = visible + ' pegawai';
  }
  for (const category of categories) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = category;
    button.onclick = () => {
      selected = category;
      update();
    };
    bar.append(button);
  }
  table.parentElement.before(bar, count);
  search?.addEventListener('input', update);
  update();
}
