import fs from 'fs';
import path from 'path';

const rootDir = process.cwd();

const oldFile = path.join(rootDir, 'public/assets/tankList.json');
const newFile = path.join(rootDir, 'public/assets/lastTankList.json');
const outFile = path.join(rootDir, 'public/assets/tankList.merged.json');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function isLocalTankImage(value) {
  return typeof value === 'string' && value.startsWith('/images/tanks/');
}

function mergeTankLists() {
  const oldJson = readJson(oldFile);
  const newJson = readJson(newFile);

  const oldData = oldJson.data || {};
  const newData = newJson.data || {};

  const mergedData = {};
  let preservedLocalImageCount = 0;

  for (const [id, newTank] of Object.entries(newData)) {
    const oldTank = oldData[id];
    const mergedTank = {...newTank};

    const oldPreview = oldTank?.images?.preview || '';
    const oldNormal = oldTank?.images?.normal || '';

    const hasLocalPreview = isLocalTankImage(oldPreview);
    const hasLocalNormal = isLocalTankImage(oldNormal);

    if (hasLocalPreview || hasLocalNormal) {
      mergedTank.images = {
        preview: hasLocalPreview ? oldPreview : (newTank.images?.preview || ''),
        normal: hasLocalNormal ? oldNormal : (newTank.images?.normal || '')
      };
      preservedLocalImageCount++;
    }

    mergedData[id] = mergedTank;
  }

  const result = {
    ...newJson,
    data: mergedData
  };

  fs.writeFileSync(outFile, JSON.stringify(result, null, 2), 'utf8');

  const oldCount = Object.keys(oldData).length;
  const newCount = Object.keys(newData).length;
  const mergedCount = Object.keys(mergedData).length;

  console.log('Merge complete');
  console.log(`Old tanks: ${oldCount}`);
  console.log(`New tanks: ${newCount}`);
  console.log(`Merged tanks: ${mergedCount}`);
  console.log(`Preserved local image overrides: ${preservedLocalImageCount}`);
  console.log(`Output: ${outFile}`);
}

mergeTankLists();
