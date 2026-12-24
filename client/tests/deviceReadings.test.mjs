import test from 'node:test';
import assert from 'node:assert/strict';
import { lineReader, parseReading } from '../src/components/Supervisor/readings.js';

test('accept only labelled analyzer pairs', () => {
  assert.deepEqual(parseReading('analyzer','FAT:4.20% SNF=8.50%'), {fat:'4.20',snf:'8.50'});
  for (const bad of ['4.2 8.50','FAT:-4 SNF:8','FAT:4','ERR FAT:4 SNF:8']) {
    assert.equal(parseReading('analyzer',bad),null);
  }
});
test('preserve scale units and reject unstable, gross or missing units', () => {
  assert.deepEqual(parseReading('scale','ST,NT,+12.50 kg'), {value:'12.50',unit:'KG',stable:true});
  assert.deepEqual(parseReading('scale','12.1 L'), {value:'12.1',unit:'L',stable:false});
  for (const bad of ['US,NT,+12 kg','ST,GS,+12 kg','12','-1 L','0 kg']) {
    assert.equal(parseReading('scale',bad),null);
  }
});
test('handle fragmented frames and reject malformed frames in full', () => {
  const lines = [];
  const feed = lineReader(line => lines.push(line));
  for (const part of ['FA','T:4 SNF:8\r','\n',' '.repeat(257)+'12 kg\n','\x0012 kg\r12 L\n']) {
    feed(new TextEncoder().encode(part));
  }
  assert.deepEqual(lines,['FAT:4 SNF:8',null,null,'12 L']);
});
