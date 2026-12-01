const SHEET_SECRET = 'W3ed1ng_2026!';
const SHEET_ID = '1jbTL46lefucOwzk2Ar5cR_fT8Z7DYK4OCxC_37ZtymI';

function getDatabaseSheet() {
  const spreadsheet = SpreadsheetApp.openById(SHEET_ID);
  let sheet = spreadsheet.getSheetByName('Database');
  if (!sheet) {
    sheet = spreadsheet.insertSheet('Database');
    sheet.appendRow(['Key', 'JSON', 'Updated At']);
  }
  return sheet;
}

function readValue(sheet, key) {
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === key) return String(values[i][1] || '');
  }
  return null;
}

function writeValue(sheet, key, value) {
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === key) {
      sheet.getRange(i + 1, 2, 1, 2).setValues([[value, new Date()]]);
      return;
    }
  }
  sheet.appendRow([key, value, new Date()]);
}

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(request) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const body = JSON.parse(request.postData.contents);
    if (body.secret !== SHEET_SECRET) return jsonResponse({ ok: false, error: 'Invalid secret' });

    const sheet = getDatabaseSheet();
    if (body.action === 'get') {
      const value = readValue(sheet, String(body.key));
      return jsonResponse({ ok: true, found: value !== null, value });
    }
    if (body.action === 'set') {
      writeValue(sheet, String(body.key), String(body.value));
      SpreadsheetApp.flush();
      return jsonResponse({ ok: true });
    }
    return jsonResponse({ ok: false, error: 'Unknown action' });
  } catch (error) {
    return jsonResponse({ ok: false, error: String(error) });
  } finally {
    lock.releaseLock();
  }
}
