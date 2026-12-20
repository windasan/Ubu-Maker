export const exportPrivate = async (rows, ext, headers, filename) => {
  const columns = headers || {
    employee: 'ID karyawan',
    fullName: 'Nama lengkap',
    nickname: 'Nickname sistem',
    preferredName: 'Nama panggilan',
    email: 'Email',
    jobTitle: 'Posisi',
    officeLevel: 'Level',
    employeeStatus: 'Status kerja',
    contractEnd: 'Akhir kontrak',
    joinDate: 'Mulai kerja',
    birthPlace: 'Tempat lahir',
    birthDate: 'Tanggal lahir',
    gender: 'Jenis kelamin',
    religion: 'Agama',
    nationalId: 'NIK',
    phone: 'WhatsApp',
    mobile: 'Nomor HP',
    address: 'Alamat',
    marital: 'Status perkawinan',
    spouse: 'Pasangan',
    spouseBirthDate: 'Tanggal lahir pasangan',
    children: 'Anak',
    ktp: 'KTP tersedia',
    portrait: 'Pasfoto tersedia',
    recording: 'Rekaman tersedia',
  };
  const values = r =>
    Object.keys(columns).map(k => {
      const v = r[k];
      if (Array.isArray(v))
        return v.map(c => [c.name, c.birthDate, c.gender].filter(Boolean).join(' · ')).join('; ');
      return typeof v === 'boolean' ? (v ? 'Ya' : 'Tidak') : String(v ?? '');
    });
  const library = ext === 'xlsx' ? 'jszip' : 'pdf-lib';
  if (!(ext === 'xlsx' ? window.JSZip : window.PDFLib))
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = '/office-export/' + library + '.min.js';
      s.onload = resolve;
      s.onerror = reject;
      document.head.append(s);
    });
  let blob;
  if (ext === 'xlsx') {
    const zip = new window.JSZip(),
      ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
      rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const relationships = (type, target) =>
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' +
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
    zip.file('_rels/.rels', relationships('officeDocument', 'xl/workbook.xml'));
    zip.file('xl/_rels/workbook.xml.rels', relationships('worksheet', 'worksheets/sheet1.xml'));
    zip.file(
      'xl/workbook.xml',
      '<workbook xmlns="' +
        ns +
        '" xmlns:r="' +
        rel +
        '"><sheets><sheet name="Profil" sheetId="1" r:id="rId1"/></sheets></workbook>',
    );
    const xml = v => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    zip.file(
      'xl/worksheets/sheet1.xml',
      '<worksheet xmlns="' +
        ns +
        '"><sheetData>' +
        [Object.values(columns), ...rows.map(values)]
          .map(
            (r, i) =>
              '<row r="' +
              (i + 1) +
              '">' +
              r
                .map(
                  (v, j) =>
                    '<c r="' +
                    String.fromCharCode(65 + j) +
                    (i + 1) +
                    '" t="inlineStr"><is><t>' +
                    xml(v) +
                    '</t></is></c>',
                )
                .join('') +
              '</row>',
          )
          .join('') +
        '</sheetData></worksheet>',
    );
    blob = await zip.generateAsync({type: 'blob'});
  } else {
    const doc = await window.PDFLib.PDFDocument.create(),
      font = await doc.embedFont(window.PDFLib.StandardFonts.Helvetica);
    for (const r of rows) {
      let page = doc.addPage(),
        y = 790;
      const line = s => {
        if (y < 45) {
          page = doc.addPage();
          y = 790;
        }
        page.drawText(s, {x: 35, y, font, size: 10});
        y -= 16;
      };
      for (const [i, v] of values(r).entries()) {
        let segment = '';
        for (const word of (Object.values(columns)[i] + ' — ' + (v || '—')).split(/\s+/)) {
          const printable = [...word]
            .map(c => {
              try {
                font.encodeText(c);
                return c;
              } catch {
                return '?';
              }
            })
            .join('');
          if (font.widthOfTextAtSize(segment + ' ' + printable, 10) > 510) {
            line(segment);
            segment = '';
          }
          segment += (segment ? ' ' : '') + printable;
        }
        line(segment);
      }
    }
    blob = new Blob([await doc.save()], {type: 'application/pdf'});
  }
  const a = document.createElement('a'),
    url = URL.createObjectURL(blob);
  a.href = url;
  a.download = (filename || 'Data-Pribadi-UVI') + '.' + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};
