'use strict';
const path = require('path');

function isSheetsEnabled() {
  return Boolean(process.env.GOOGLE_SHEET_WEBAPP_URL);
}

async function sheetsRequest(action, key, value) {
  const response = await fetch(process.env.GOOGLE_SHEET_WEBAPP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      secret: process.env.GOOGLE_SHEET_SECRET || '',
      action,
      key,
      value,
    }),
  });
  if (!response.ok) throw new Error(`Google Sheets: ${response.status}`);
  return response.json();
}

async function readJson(key, fallback) {
  if (!isSheetsEnabled()) throw new Error('GOOGLE_SHEET_WEBAPP_URL is not configured');
  const result = await sheetsRequest('get', key);
  if (!result.found) return structuredClone(fallback);
  try { return typeof result.value === 'string' ? JSON.parse(result.value) : result.value; }
  catch { return structuredClone(fallback); }
}

async function writeJson(key, value) {
  if (!isSheetsEnabled()) throw new Error('GOOGLE_SHEET_WEBAPP_URL is not configured');
  const result = await sheetsRequest('set', key, JSON.stringify(value));
  if (!result.ok) throw new Error(result.error || 'Google Sheets write failed');
}

async function uploadBlob(buffer, filename, contentType) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error('BLOB_READ_WRITE_TOKEN is not configured');
  const { put } = require('@vercel/blob');
  const object = await put(path.posix.join('uploads', filename), buffer, {
    access: 'public',
    addRandomSuffix: false,
    contentType,
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });
  return object.url;
}

module.exports = { isSheetsEnabled, readJson, writeJson, uploadBlob };
