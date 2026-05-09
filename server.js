const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const multer = require('multer');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));
app.use(express.static('public'));
app.use('/uploads', express.static('uploads'));

if (!fs.existsSync('uploads')) {
  fs.mkdirSync('uploads');
}

const db = new sqlite3.Database('./avatarStudio.db');

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS artworks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    image_data TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS palettes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    colors TEXT,
    name TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  const defaultColors = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
    '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'
  ];
  
  db.all('SELECT COUNT(*) as count FROM palettes', (err, rows) => {
    if (err) return;
    if (rows[0].count === 0) {
      db.run('INSERT INTO palettes (colors, name) VALUES (?, ?)', 
        [JSON.stringify(defaultColors), '默认调色板']);
    }
  });
});

const upload = multer({ dest: 'uploads/', limits: { fileSize: 10 * 1024 * 1024 } });

app.post('/api/upload', upload.single('photo'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '请上传照片' });
  }
  
  res.json({ 
    success: true, 
    filePath: '/uploads/' + req.file.filename,
    filename: req.file.originalname
  });
});

app.post('/api/artworks', (req, res) => {
  const { imageData } = req.body;
  
  if (!imageData) {
    return res.status(400).json({ error: '缺少图像数据' });
  }

  db.run('INSERT INTO artworks (image_data) VALUES (?)', [imageData], function(err) {
    if (err) {
      return res.status(500).json({ error: '保存失败' });
    }
    res.json({ success: true, id: this.lastID });
  });
});

app.get('/api/artworks', (req, res) => {
  db.all('SELECT * FROM artworks ORDER BY created_at DESC', (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '获取作品失败' });
    }
    res.json(rows);
  });
});

app.get('/api/artworks/:id', (req, res) => {
  db.get('SELECT * FROM artworks WHERE id = ?', [req.params.id], (err, row) => {
    if (err || !row) {
      return res.status(404).json({ error: '作品不存在' });
    }
    res.json(row);
  });
});

app.delete('/api/artworks/:id', (req, res) => {
  db.run('DELETE FROM artworks WHERE id = ?', [req.params.id], function(err) {
    if (err) {
      return res.status(500).json({ error: '删除失败' });
    }
    res.json({ success: true, deleted: this.changes });
  });
});

app.post('/api/palettes', (req, res) => {
  const { colors, name } = req.body;
  
  if (!colors) {
    return res.status(400).json({ error: '缺少颜色数据' });
  }

  db.run('INSERT INTO palettes (colors, name) VALUES (?, ?)', 
    [JSON.stringify(colors), name || '我的调色板'], 
    function(err) {
      if (err) {
        return res.status(500).json({ error: '保存失败' });
      }
      res.json({ success: true, id: this.lastID });
  });
});

app.get('/api/palettes', (req, res) => {
  db.all('SELECT * FROM palettes ORDER BY created_at DESC', (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '获取调色板失败' });
    }
    const result = rows.map(row => ({
      ...row,
      colors: JSON.parse(row.colors)
    }));
    res.json(result);
  });
});

app.delete('/api/palettes/:id', (req, res) => {
  db.run('DELETE FROM palettes WHERE id = ?', [req.params.id], function(err) {
    if (err) {
      return res.status(500).json({ error: '删除失败' });
    }
    res.json({ success: true, deleted: this.changes });
  });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`手绘头像工坊已启动: http://localhost:${PORT}`);
});
