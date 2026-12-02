// Minimal JSON-file persistence layer. Each collection is a file in /data.
// Kept behind a small API so it can be swapped for MongoDB/Postgres later.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

function collection(name) {
  const file = path.join(DATA_DIR, `${name}.json`);
  let rows = [];
  if (fs.existsSync(file)) rows = JSON.parse(fs.readFileSync(file, 'utf8'));

  const save = () => fs.writeFileSync(file, JSON.stringify(rows, null, 2));

  return {
    all: () => rows.slice(),
    find: (pred) => rows.filter(pred),
    findOne: (pred) => rows.find(pred) || null,
    insert(doc) {
      const row = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...doc };
      rows.push(row);
      save();
      return row;
    },
    update(id, changes) {
      const row = rows.find((r) => r.id === id);
      if (!row) return null;
      Object.assign(row, changes, { updatedAt: new Date().toISOString() });
      save();
      return row;
    },
    remove(id) {
      const before = rows.length;
      rows = rows.filter((r) => r.id !== id);
      if (rows.length !== before) save();
      return rows.length !== before;
    },
  };
}

module.exports = {
  users: collection('users'),
  notes: collection('notes'),
  messages: collection('messages'),
};
