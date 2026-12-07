/* =========================================================
   XLSX writer (native ZIP + OpenXML, tanpa library eksternal)
   ========================================================= */
(function () {
  'use strict';
  const CFG = window.ASPIRASI_CONFIG;
  const C = window.Core;

  const encoder = new TextEncoder();
  const xmlEscape = (value) => String(value == null ? '' : value)
    .replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[ch]))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .slice(0, 32760);
  const xmlAttr = xmlEscape;

  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i += 1) {
      crc ^= bytes[i];
      for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function zipStore(files) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    const dosTime = 0;
    const dosDate = 0x21;
    files.forEach((file) => {
      const name = encoder.encode(file.name);
      const data = typeof file.data === 'string' ? encoder.encode(file.data) : file.data;
      const crc = crc32(data);
      const local = new Uint8Array(30 + name.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034B50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, name.length, true);
      lv.setUint16(28, 0, true);
      local.set(name, 30);
      localParts.push(local, data);

      const central = new Uint8Array(46 + name.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014B50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      central.set(name, 46);
      centralParts.push(central);
      offset += local.length + data.length;
    });
    const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054B50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);
    const total = offset + centralSize + end.length;
    const out = new Uint8Array(total);
    let cursor = 0;
    localParts.forEach((part) => { out.set(part, cursor); cursor += part.length; });
    centralParts.forEach((part) => { out.set(part, cursor); cursor += part.length; });
    out.set(end, cursor);
    return out;
  }

  const columnName = (index) => {
    let n = index + 1;
    let result = '';
    while (n > 0) {
      const mod = (n - 1) % 26;
      result = String.fromCharCode(65 + mod) + result;
      n = Math.floor((n - 1) / 26);
    }
    return result;
  };

  const STYLE = { DEFAULT: 0, HEADER: 1, TEXT: 2, PERCENT: 3, NUMBER: 4, MUTED: 5, TITLE: 6, LABEL: 7, STRONG: 8, TOTAL: 9 };
  const workbookDate = (value) => {
    const date = value ? new Date(value) : new Date();
    if (isNaN(date.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds());
  };

  function cellXml(ref, value, style) {
    const s = style == null ? STYLE.DEFAULT : style;
    if (value === null || value === undefined || value === '') {
      if (s === STYLE.DEFAULT) return '';
      return '<c r="' + ref + '" s="' + s + '"/>';
    }
    if (typeof value === 'number' && isFinite(value)) {
      return '<c r="' + ref + '" s="' + s + '"><v>' + value + '</v></c>';
    }
    return '<c r="' + ref + '" s="' + s + '" t="inlineStr"><is><t xml:space="preserve">' + xmlEscape(value) + '</t></is></c>';
  }

  function worksheetXml(sheet) {
    const columns = sheet.columns || [];
    const rows = sheet.rows || [];
    const freeze = sheet.freeze !== false;
    const filter = sheet.autoFilter !== false;
    const lastCol = Math.max(1, columns.length) - 1;
    const lastRow = Math.max(1, rows.length);
    const colsXml = columns.map((col, index) => '<col min="' + (index + 1) + '" max="' + (index + 1) + '" width="' + (col.width || 16) + '" customWidth="1"/>').join('');
    const rowsXml = rows.map((row, rowIndex) => {
      const rowNum = rowIndex + 1;
      const height = rowIndex === 0 && sheet.headerRow !== false ? ' ht="28" customHeight="1"' : (row.__height ? ' ht="' + row.__height + '" customHeight="1"' : '');
      const cells = row.map((cell, colIndex) => {
        const item = (cell && typeof cell === 'object' && !Array.isArray(cell)) ? cell : { value: cell };
        const ref = columnName(colIndex) + rowNum;
        return cellXml(ref, item.value, item.style);
      }).join('');
      return '<row r="' + rowNum + '"' + height + '>' + cells + '</row>';
    }).join('');
    const pane = freeze ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/>' : '<selection activeCell="A1" sqref="A1"/>';
    const filterXml = filter ? '<autoFilter ref="A1:' + columnName(lastCol) + Math.max(1, rows.length) + '"/>' : '';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<dimension ref="A1:' + columnName(lastCol) + lastRow + '"/>' +
        '<sheetViews><sheetView workbookViewId="0" tabSelected="' + (sheet.selected ? 1 : 0) + '">' + pane + '</sheetView></sheetViews>' +
        '<sheetFormatPr defaultRowHeight="17"/>' +
        '<cols>' + colsXml + '</cols>' +
        '<sheetData>' + rowsXml + '</sheetData>' +
        filterXml +
        '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' +
        (sheet.landscape ? '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>' : '') +
      '</worksheet>';
  }

  function stylesXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<numFmts count="1"><numFmt numFmtId="164" formatCode="0.0%"/></numFmts>' +
        '<fonts count="6">' +
          '<font><sz val="10"/><color rgb="FF111A2B"/><name val="Calibri"/><family val="2"/></font>' +
          '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>' +
          '<font><b/><sz val="10"/><color rgb="FF111A2B"/><name val="Calibri"/><family val="2"/></font>' +
          '<font><sz val="9"/><color rgb="FF6D7483"/><name val="Calibri"/><family val="2"/></font>' +
          '<font><b/><sz val="16"/><color rgb="FF111A2B"/><name val="Calibri"/><family val="2"/></font>' +
          '<font><b/><sz val="10"/><color rgb="FF1D714A"/><name val="Calibri"/><family val="2"/></font>' +
        '</fonts>' +
        '<fills count="4">' +
          '<fill><patternFill patternType="none"/></fill>' +
          '<fill><patternFill patternType="gray125"/></fill>' +
          '<fill><patternFill patternType="solid"><fgColor rgb="FF111A2B"/><bgColor indexed="64"/></patternFill></fill>' +
          '<fill><patternFill patternType="solid"><fgColor rgb="FFF4F2E9"/><bgColor indexed="64"/></patternFill></fill>' +
        '</fills>' +
        '<borders count="2">' +
          '<border><left/><right/><top/><bottom/><diagonal/></border>' +
          '<border><left/><right/><top/><bottom style="thin"><color rgb="FFE5E1D5"/></bottom><diagonal/></border>' +
        '</borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="10">' +
          '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
          '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>' +
          '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
          '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
          '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf>' +
          '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
          '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
          '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
          '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
          '<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +
        '</cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
        '<dxfs count="0"/>' +
        '<tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>' +
      '</styleSheet>';
  }

  const H = (values) => values.map((value) => ({ value: value, style: STYLE.HEADER }));
  const T = (values) => values.map((value) => ({ value: value, style: STYLE.TEXT }));
  const N = (values) => values.map((value) => ({ value: value, style: STYLE.NUMBER }));
  const P = (values) => values.map((value) => ({ value: value, style: STYLE.PERCENT }));

  function votedStats(votes, eventId) {
    const stats = { total: 0, bagus: 0, biasa: 0, kurang: 0 };
    votes.forEach((vote) => {
      if (vote.eventId !== eventId) return;
      if (stats[vote.choice] === undefined) return;
      stats[vote.choice] += 1;
      stats.total += 1;
    });
    return stats;
  }

  function buildWorkbook(payload) {
    const data = payload || {};
    const events = Array.isArray(data.events) ? data.events : [];
    const allVotes = Array.isArray(data.votes) ? data.votes : [];
    const map = new Map();
    allVotes.forEach((vote) => {
      if (!vote || !vote.eventId || !vote.nis) return;
      const key = vote.eventId + '#' + C.normalizeNis(vote.nis);
      const prev = map.get(key);
      if (!prev || new Date(vote.createdAt) > new Date(prev.createdAt)) map.set(key, vote);
    });
    const votes = Array.from(map.values()).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    const generatedAt = data.generatedAt || new Date().toISOString();
    const eventRows = [];
    const rekapRows = [];
    let allBagus = 0, allBiasa = 0, allKurang = 0, allTotal = 0;
    events.forEach((event) => {
      const s = votedStats(votes, event.id);
      allBagus += s.bagus; allBiasa += s.biasa; allKurang += s.kurang; allTotal += s.total;
      const avg = s.total ? (s.bagus * 3 + s.biasa * 2 + s.kurang) / s.total : 0;
      eventRows.push(T([
        event.id,
        event.name,
        event.status === 'aktif' ? 'Aktif' : 'Arsip',
        event.note || '',
        workbookDate(event.createdAt),
        event.archivedAt ? workbookDate(event.archivedAt) : '',
        s.total,
        s.bagus,
        s.total ? s.bagus / s.total : 0,
        s.biasa,
        s.total ? s.biasa / s.total : 0,
        s.kurang,
        s.total ? s.kurang / s.total : 0
      ]));
      rekapRows.push(T([
        event.id,
        event.name,
        event.status === 'aktif' ? 'Aktif' : 'Arsip',
        s.total,
        s.bagus,
        s.total ? s.bagus / s.total : 0,
        s.biasa,
        s.total ? s.biasa / s.total : 0,
        s.kurang,
        s.total ? s.kurang / s.total : 0,
        Math.round(avg * 100) / 100,
        workbookDate(event.updatedAt)
      ]));
    });

    const voteRows = votes.map((vote) => T([
      workbookDate(vote.createdAt),
      vote.eventId,
      vote.eventName,
      vote.nis,
      vote.nama,
      vote.kelas,
      CFG.choices[vote.choice] ? CFG.choices[vote.choice].label : vote.choice,
      vote.score,
      vote.deviceId || ''
    ]));
    const studentRows = votes.map((vote) => T([
      vote.nis,
      vote.nama,
      vote.kelas,
      vote.eventId,
      vote.eventName,
      CFG.choices[vote.choice] ? CFG.choices[vote.choice].label : vote.choice,
      vote.score,
      workbookDate(vote.createdAt)
    ]));
    const active = events.find((event) => event.status === 'aktif') || null;
    const summaryRows = [
      [{ value: 'LAPORAN ASPIRASI SISWA SMK WIRASABA', style: STYLE.TITLE }],
      [{ value: 'Rekap suara acara sekolah · dibuat otomatis oleh aplikasi', style: STYLE.MUTED }],
      [{ value: '' }],
      [{ value: 'INFORMASI', style: STYLE.LABEL }, { value: '', style: STYLE.LABEL }],
      [{ value: 'Dibuat pada', style: STYLE.LABEL }, { value: workbookDate(generatedAt), style: STYLE.TEXT }],
      [{ value: 'Sumber data', style: STYLE.LABEL }, { value: 'Aplikasi Aspirasi Siswa SMK WIRASABA · cloud JSON', style: STYLE.TEXT }],
      [{ value: 'Total acara', style: STYLE.LABEL }, { value: events.length, style: STYLE.NUMBER }],
      [{ value: 'Total suara tercatat', style: STYLE.LABEL }, { value: allTotal, style: STYLE.STRONG }],
      [{ value: 'Acara aktif', style: STYLE.LABEL }, { value: active ? active.name : 'Tidak ada acara aktif', style: STYLE.TEXT }],
      [{ value: '' }],
      [{ value: 'HASIL KESELURUHAN', style: STYLE.LABEL }, { value: 'JUMLAH', style: STYLE.LABEL }, { value: 'PERSENTASE', style: STYLE.LABEL }],
      [{ value: 'Bagus', style: STYLE.TEXT }, { value: allBagus, style: STYLE.NUMBER }, { value: allTotal ? allBagus / allTotal : 0, style: STYLE.PERCENT }],
      [{ value: 'Biasa aja', style: STYLE.TEXT }, { value: allBiasa, style: STYLE.NUMBER }, { value: allTotal ? allBiasa / allTotal : 0, style: STYLE.PERCENT }],
      [{ value: 'Kurang bagus', style: STYLE.TEXT }, { value: allKurang, style: STYLE.NUMBER }, { value: allTotal ? allKurang / allTotal : 0, style: STYLE.PERCENT }],
      [{ value: '' }],
      [{ value: 'CATATAN', style: STYLE.LABEL }],
      [{ value: 'Satu NIS hanya dihitung satu kali per acara. Baris duplikat dengan waktu lebih lama diabaikan saat ekspor.', style: STYLE.MUTED }],
      [{ value: 'Data mentah lengkap tersedia di sheet VOTING dan DATA_SISWA. Rekap per acara ada di sheet REKAP.', style: STYLE.MUTED }]
    ];

    const sheets = [
      {
        name: 'RINGKASAN',
        selected: true,
        freeze: false,
        autoFilter: false,
        rows: summaryRows,
        columns: [{ width: 34 }, { width: 24 }, { width: 16 }]
      },
      {
        name: 'DATA_SISWA',
        columns: [{ width: 18 }, { width: 26 }, { width: 16 }, { width: 22 }, { width: 30 }, { width: 18 }, { width: 8 }, { width: 20 }],
        rows: [H(['NIS', 'Nama', 'Kelas', 'ID Acara', 'Acara', 'Pilihan', 'Skor', 'Waktu']), ...studentRows]
      },
      {
        name: 'VOTING',
        columns: [{ width: 20 }, { width: 22 }, { width: 30 }, { width: 18 }, { width: 26 }, { width: 16 }, { width: 18 }, { width: 8 }, { width: 28 }],
        rows: [H(['Waktu', 'ID Acara', 'Acara', 'NIS', 'Nama', 'Kelas', 'Pilihan', 'Skor', 'Device']), ...voteRows]
      },
      {
        name: 'ACARA',
        columns: [{ width: 22 }, { width: 32 }, { width: 10 }, { width: 42 }, { width: 20 }, { width: 20 }, { width: 10 }, { width: 8 }, { width: 10 }, { width: 8 }, { width: 10 }, { width: 8 }, { width: 10 }],
        rows: [H(['ID Acara', 'Nama Acara', 'Status', 'Catatan', 'Dibuat', 'Diarsipkan', 'Total', 'Bagus', 'Bagus %', 'Biasa', 'Biasa %', 'Kurang', 'Kurang %']), ...eventRows]
      },
      {
        name: 'REKAP',
        columns: [{ width: 22 }, { width: 34 }, { width: 10 }, { width: 10 }, { width: 8 }, { width: 10 }, { width: 8 }, { width: 10 }, { width: 8 }, { width: 10 }, { width: 14 }, { width: 20 }],
        rows: [H(['ID Acara', 'Nama Acara', 'Status', 'Total Suara', 'Bagus', 'Bagus %', 'Biasa', 'Biasa %', 'Kurang', 'Kurang %', 'Skor Rata-rata', 'Diperbarui']), ...rekapRows]
      }
    ];

    const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        sheets.map((sheet, index) => '<Override PartName="/xl/worksheets/sheet' + (index + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
        '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '</Types>';

    const rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
        '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>';

    const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<fileVersion appName="xl"/><workbookPr/><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="14000"/></bookViews>' +
        '<sheets>' + sheets.map((sheet, index) => '<sheet name="' + xmlAttr(sheet.name) + '" sheetId="' + (index + 1) + '" r:id="rId' + (index + 1) + '"/>').join('') + '</sheets>' +
        '<calcPr calcId="191029" fullCalcOnLoad="1"/>' +
      '</workbook>';

    const workbookRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sheets.map((sheet, index) => '<Relationship Id="rId' + (index + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (index + 1) + '.xml"/>').join('') +
        '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    const core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        '<dc:title>SMK WIRASABA — Rekap Voting</dc:title>' +
        '<dc:creator>SMK WIRASABA</dc:creator>' +
        '<cp:lastModifiedBy>SMK WIRASABA</cp:lastModifiedBy>' +
        '<dcterms:created xsi:type="dcterms:W3CDTF">' + new Date(generatedAt).toISOString().replace(/\.\d{3}Z$/, 'Z') + '</dcterms:created>' +
        '<dcterms:modified xsi:type="dcterms:W3CDTF">' + new Date(generatedAt).toISOString().replace(/\.\d{3}Z$/, 'Z') + '</dcterms:modified>' +
      '</cp:coreProperties>';

    const app = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
        '<Application>Microsoft Excel</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop>' +
        '<HeadingPairs><vt:vector size="2" baseType="variant"><vt:variant><vt:lpstr>Worksheets</vt:lpstr></vt:variant><vt:variant><vt:i4>' + sheets.length + '</vt:i4></vt:variant></vt:vector></HeadingPairs>' +
        '<TitlesOfParts><vt:vector size="' + sheets.length + '" baseType="lpstr">' + sheets.map((sheet) => '<vt:lpstr>' + xmlEscape(sheet.name) + '</vt:lpstr>').join('') + '</vt:vector></TitlesOfParts>' +
        '<Company></Company><LinksUpToDate>false</LinksUpToDate><SharedDoc>false</SharedDoc><HyperlinksChanged>false</HyperlinksChanged><AppVersion>16.0300</AppVersion>' +
      '</Properties>';

    const files = [
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rootRels },
      { name: 'xl/workbook.xml', data: workbook },
      { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
      { name: 'xl/styles.xml', data: stylesXml() },
      { name: 'docProps/core.xml', data: core },
      { name: 'docProps/app.xml', data: app }
    ];
    sheets.forEach((sheet, index) => {
      files.push({ name: 'xl/worksheets/sheet' + (index + 1) + '.xml', data: worksheetXml(sheet) });
    });
    return { bytes: zipStore(files), filename: filename(generatedAt) };
  }

  function filename(dateValue) {
    const date = dateValue ? new Date(dateValue) : new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return 'Rekap-Aspirasi-SMK-WIRASABA_' + date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + '_' + pad(date.getHours()) + pad(date.getMinutes()) + '.xlsx';
  }

  function downloadBlob(blob, filename, options) {
    const opts = options || {};
    if (opts.share && typeof File !== 'undefined' && navigator.canShare) {
      try {
        const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
        if (navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: 'Rekap Aspirasi SMK WIRASABA' }).catch(() => {});
          return;
        }
      } catch (_err) { /* fall through to download */ }
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 12000);
  }

  function downloadXlsx(payload, options) {
    const result = buildWorkbook(payload);
    const blob = new Blob([result.bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    downloadBlob(blob, result.filename, options);
    return result;
  }

  function downloadCsv(rows, filename) {
    const safeRows = (rows || []).map((row) => row.map((cell) => {
      const value = cell == null ? '' : String(cell);
      return /[",\n;]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
    }).join(','));
    const blob = new Blob(['\uFEFF' + safeRows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    downloadBlob(blob, filename || 'aspirasi-siswa-wb.csv');
  }

  window.XLSXExport = {
    buildWorkbook,
    downloadXlsx,
    downloadBlob,
    downloadCsv,
    filename,
    worksheetXml,
    zipStore,
    xmlEscape
  };
})();
