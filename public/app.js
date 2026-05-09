const state = {
  currentSection: 'upload-section',
  currentStep: 1,
  currentTool: 'brush',
  currentColor: '#FF6B6B',
  brushSize: 15,
  isDrawing: false,
  lastX: 0,
  lastY: 0,
  imageHistory: [],
  historyIndex: -1,
  originalImage: null,
  lineArtImageData: null,
  currentFilter: 'original',
  originalResultImageData: null
};

const defaultColors = [
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
  '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9',
  '#FFFFFF', '#000000', '#333333', '#FF9500', '#FFCC00'
];

const lineartCanvas = document.getElementById('lineart-canvas');
const colorCanvas = document.getElementById('color-canvas');
const workCanvas = document.getElementById('work-canvas');
const lineartCtx = lineartCanvas.getContext('2d');
const colorCtx = colorCanvas.getContext('2d');
const workCtx = workCanvas.getContext('2d');

function init() {
  setupEventListeners();
  loadPalette();
  renderPalette();
}

function setupEventListeners() {
  document.getElementById('upload-area').addEventListener('click', () => {
    document.getElementById('photo-input').click();
  });
  document.getElementById('upload-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    document.getElementById('photo-input').click();
  });
  document.getElementById('photo-input').addEventListener('change', handleFileSelect);

  const uploadArea = document.getElementById('upload-area');
  uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadArea.classList.add('dragover');
  });
  uploadArea.addEventListener('dragleave', () => {
    uploadArea.classList.remove('dragover');
  });
  uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
    if (e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  });

  document.getElementById('reupload-btn').addEventListener('click', () => {
    document.getElementById('photo-input').click();
  });
  document.getElementById('process-btn').addEventListener('click', processImage);

  document.getElementById('brush-tool').addEventListener('click', () => setTool('brush'));
  document.getElementById('eraser-tool').addEventListener('click', () => setTool('eraser'));
  document.getElementById('fill-tool').addEventListener('click', () => setTool('fill'));

  document.getElementById('brush-size').addEventListener('input', (e) => {
    state.brushSize = parseInt(e.target.value);
    document.getElementById('brush-size-value').textContent = state.brushSize + 'px';
  });

  document.getElementById('add-color-btn').addEventListener('click', () => {
    const color = document.getElementById('custom-color').value;
    addColorToPalette(color);
  });

  document.getElementById('undo-btn').addEventListener('click', undo);
  document.getElementById('clear-btn').addEventListener('click', clearColors);
  document.getElementById('finish-btn').addEventListener('click', finishDrawing);

  document.getElementById('continue-edit-btn').addEventListener('click', () => goToStep(3));
  document.getElementById('download-btn').addEventListener('click', downloadResult);
  document.getElementById('save-btn').addEventListener('click', saveArtwork);
  document.getElementById('new-btn').addEventListener('click', resetApp);

  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const filter = btn.dataset.filter;
      applyFilter(filter);
    });
  });

  document.querySelectorAll('.share-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const platform = btn.dataset.share;
      shareToPlatform(platform);
    });
  });

  document.getElementById('close-share-modal').addEventListener('click', () => {
    document.getElementById('share-modal').classList.add('hidden');
  });

  document.getElementById('share-modal').addEventListener('click', (e) => {
    if (e.target.id === 'share-modal') {
      document.getElementById('share-modal').classList.add('hidden');
    }
  });

  document.getElementById('nav-create').addEventListener('click', () => switchNav('create'));
  document.getElementById('nav-gallery').addEventListener('click', () => {
    switchNav('gallery');
    loadGallery();
  });
  document.getElementById('back-to-work').addEventListener('click', () => switchNav('create'));

  setupCanvasEvents();
}

function setupCanvasEvents() {
  const canvas = colorCanvas;

  const getPos = (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    let clientX, clientY;
    if (e.touches && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }
    
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const startDraw = (e) => {
    e.preventDefault();
    state.isDrawing = true;
    const pos = getPos(e);
    state.lastX = pos.x;
    state.lastY = pos.y;

    if (state.currentTool === 'fill') {
      floodFill(Math.floor(pos.x), Math.floor(pos.y), state.currentColor);
    } else {
      draw(pos.x, pos.y, true);
    }
  };

  const moveDraw = (e) => {
    if (!state.isDrawing) return;
    e.preventDefault();
    const pos = getPos(e);
    
    if (state.currentTool !== 'fill') {
      draw(pos.x, pos.y, false);
    }
    state.lastX = pos.x;
    state.lastY = pos.y;
  };

  const endDraw = (e) => {
    if (!state.isDrawing) return;
    state.isDrawing = false;
    saveHistory();
  };

  canvas.addEventListener('mousedown', startDraw);
  canvas.addEventListener('mousemove', moveDraw);
  canvas.addEventListener('mouseup', endDraw);
  canvas.addEventListener('mouseleave', endDraw);

  canvas.addEventListener('touchstart', startDraw, { passive: false });
  canvas.addEventListener('touchmove', moveDraw, { passive: false });
  canvas.addEventListener('touchend', endDraw);
}

function handleFileSelect(e) {
  if (e.target.files[0]) {
    processFile(e.target.files[0]);
  }
}

function processFile(file) {
  if (!file.type.startsWith('image/')) {
    showToast('请上传图片文件');
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      state.originalImage = img;
      document.getElementById('preview-img').src = e.target.result;
      document.getElementById('upload-area').classList.add('hidden');
      document.getElementById('preview-area').classList.remove('hidden');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function processImage() {
  goToStep(2);
  
  setTimeout(() => {
    const img = state.originalImage;
    const maxSize = 1600;
    let width = img.width;
    let height = img.height;
    
    if (width > maxSize || height > maxSize) {
      const ratio = Math.min(maxSize / width, maxSize / height);
      width = Math.floor(width * ratio);
      height = Math.floor(height * ratio);
    }

    lineartCanvas.width = width;
    lineartCanvas.height = height;
    colorCanvas.width = width;
    colorCanvas.height = height;
    workCanvas.width = width;
    workCanvas.height = height;

    lineartCtx.drawImage(img, 0, 0, width, height);
    
    const imageData = lineartCtx.getImageData(0, 0, width, height);
    const lineArt = detectEdges(imageData, width, height);
    
    lineartCtx.putImageData(lineArt, 0, 0);
    state.lineArtImageData = lineArt;

    colorCtx.clearRect(0, 0, width, height);
    colorCtx.fillStyle = '#FFFFFF';
    colorCtx.fillRect(0, 0, width, height);
    
    renderCombinedCanvas();
    saveHistory();
    
    goToStep(3);
  }, 1000);
}

function detectEdges(imageData, width, height) {
  const data = imageData.data;
  const result = new Uint8ClampedArray(data.length);

  const grayscale = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    const gray = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    grayscale[i] = gray;
  }

  const equalized = equalizeHistogram(grayscale, width, height);

  const edgeData = new Uint8Array(width * height).fill(255);
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      
      const gx = 
        -equalized[idx - width - 1] + equalized[idx - width + 1] -
        2 * equalized[idx - 1] + 2 * equalized[idx + 1] -
        equalized[idx + width - 1] + equalized[idx + width + 1];
      
      const gy = 
        -equalized[idx - width - 1] - 2 * equalized[idx - width] - equalized[idx - width + 1] +
        equalized[idx + width - 1] + 2 * equalized[idx + width] + equalized[idx + width + 1];
      
      const magnitude = Math.sqrt(gx * gx + gy * gy);
      edgeData[idx] = magnitude > 20 ? 0 : 255;
    }
  }

  const closedEdges = morphologicalClose(edgeData, width, height, 2);

  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    const edge = closedEdges[i];
    result[idx] = edge;
    result[idx + 1] = edge;
    result[idx + 2] = edge;
    result[idx + 3] = 255;
  }

  return new ImageData(result, width, height);
}

function equalizeHistogram(grayscale, width, height) {
  const histogram = new Array(256).fill(0);
  const size = width * height;
  
  for (let i = 0; i < size; i++) {
    histogram[grayscale[i]]++;
  }
  
  const cdf = new Array(256).fill(0);
  cdf[0] = histogram[0];
  for (let i = 1; i < 256; i++) {
    cdf[i] = cdf[i - 1] + histogram[i];
  }
  
  const cdfMin = cdf.find(v => v > 0);
  const cdfMax = size;
  const equalized = new Uint8Array(size);
  
  if (cdfMin === cdfMax) {
    for (let i = 0; i < size; i++) {
      equalized[i] = grayscale[i];
    }
    return equalized;
  }
  
  for (let i = 0; i < size; i++) {
    equalized[i] = Math.round(((cdf[grayscale[i]] - cdfMin) / (cdfMax - cdfMin)) * 255);
  }
  
  return equalized;
}

function morphologicalClose(edgeData, width, height, kernelSize) {
  const result = new Uint8Array(edgeData);
  const temp = new Uint8Array(width * height);
  const k = kernelSize;
  
  for (let y = k; y < height - k; y++) {
    for (let x = k; x < width - k; x++) {
      const idx = y * width + x;
      let hasEdge = false;
      
      for (let dy = -k; dy <= k && !hasEdge; dy++) {
        for (let dx = -k; dx <= k && !hasEdge; dx++) {
          if (edgeData[(y + dy) * width + (x + dx)] === 0) {
            hasEdge = true;
          }
        }
      }
      
      temp[idx] = hasEdge ? 0 : 255;
    }
  }
  
  for (let y = k; y < height - k; y++) {
    for (let x = k; x < width - k; x++) {
      const idx = y * width + x;
      let allEdge = true;
      
      for (let dy = -k; dy <= k && allEdge; dy++) {
        for (let dx = -k; dx <= k && allEdge; dx++) {
          if (temp[(y + dy) * width + (x + dx)] !== 0) {
            allEdge = false;
          }
        }
      }
      
      result[idx] = allEdge ? 0 : 255;
    }
  }
  
  return result;
}

function renderCombinedCanvas() {
  workCtx.clearRect(0, 0, workCanvas.width, workCanvas.height);
  workCtx.fillStyle = '#FFFFFF';
  workCtx.fillRect(0, 0, workCanvas.width, workCanvas.height);
  
  workCtx.drawImage(colorCanvas, 0, 0);
  workCtx.drawImage(lineartCanvas, 0, 0);
}

function draw(x, y, isStart) {
  if (state.currentTool === 'fill') return;
  
  const brushRadius = state.brushSize / 2;
  const safeMargin = Math.max(2, Math.floor(brushRadius * 0.5));
  
  if (!isSafeToDraw(x, y, brushRadius, safeMargin)) {
    if (!isStart) {
      state.lastX = x;
      state.lastY = y;
    }
    return;
  }
  
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = colorCanvas.width;
  tempCanvas.height = colorCanvas.height;
  const tempCtx = tempCanvas.getContext('2d');
  tempCtx.drawImage(colorCanvas, 0, 0);
  
  tempCtx.lineCap = 'round';
  tempCtx.lineJoin = 'round';
  tempCtx.lineWidth = state.brushSize;

  if (state.currentTool === 'eraser') {
    tempCtx.globalCompositeOperation = 'destination-out';
    tempCtx.strokeStyle = 'rgba(255,255,255,1)';
  } else {
    tempCtx.globalCompositeOperation = 'source-over';
    tempCtx.strokeStyle = state.currentColor;
  }

  if (isStart) {
    tempCtx.beginPath();
    tempCtx.arc(x, y, brushRadius, 0, Math.PI * 2);
    tempCtx.fillStyle = state.currentTool === 'eraser' ? 'rgba(255,255,255,1)' : state.currentColor;
    tempCtx.fill();
  } else {
    const points = interpolatePoints(state.lastX, state.lastY, x, y);
    for (let i = 0; i < points.length; i++) {
      const point = points[i];
      if (!isSafeToDraw(point.x, point.y, brushRadius, safeMargin)) continue;
      
      tempCtx.beginPath();
      tempCtx.arc(point.x, point.y, brushRadius, 0, Math.PI * 2);
      tempCtx.fillStyle = state.currentTool === 'eraser' ? 'rgba(255,255,255,1)' : state.currentColor;
      tempCtx.fill();
    }
  }

  tempCtx.globalCompositeOperation = 'source-over';
  
  applyBoundaryConstraint(tempCtx, tempCanvas, colorCanvas, colorCtx);
  
  renderCombinedCanvas();
}

function interpolatePoints(x1, y1, x2, y2) {
  const distance = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
  const steps = Math.max(1, Math.floor(distance / 2));
  const points = [];
  
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push({
      x: x1 + (x2 - x1) * t,
      y: y1 + (y2 - y1) * t
    });
  }
  
  return points;
}

function isSafeToDraw(x, y, radius, margin) {
  if (!state.lineArtImageData) return true;
  
  const lineData = state.lineArtImageData.data;
  const width = colorCanvas.width;
  const height = colorCanvas.height;
  
  const checkRadius = radius + margin;
  
  for (let dy = -checkRadius; dy <= checkRadius; dy += 2) {
    for (let dx = -checkRadius; dx <= checkRadius; dx += 2) {
      if (dx * dx + dy * dy > checkRadius * checkRadius) continue;
      
      const px = Math.floor(x + dx);
      const py = Math.floor(y + dy);
      
      if (px < 0 || px >= width || py < 0 || py >= height) continue;
      
      const idx = (py * width + px) * 4;
      if (lineData[idx] < 180) {
        return false;
      }
    }
  }
  
  return true;
}

function applyBoundaryConstraint(sourceCtx, sourceCanvas, targetCanvas, targetCtx) {
  const sourceData = sourceCtx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
  const lineData = state.lineArtImageData.data;
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const sData = sourceData.data;
  
  const targetData = targetCtx.getImageData(0, 0, targetCanvas.width, targetCanvas.height);
  const tData = targetData.data;
  
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    const isEdge = lineData[idx] < 200;
    const sourceHasColor = sData[idx + 3] > 10;
    
    if (sourceHasColor) {
      const edgeDist = getDistanceToEdge(i, width, height, lineData);
      if (edgeDist >= 2) {
        tData[idx] = sData[idx];
        tData[idx + 1] = sData[idx + 1];
        tData[idx + 2] = sData[idx + 2];
        tData[idx + 3] = sData[idx + 3];
      }
    } else {
      const edgeDist = getDistanceToEdge(i, width, height, lineData);
      if (edgeDist >= 2) {
        tData[idx] = sData[idx];
        tData[idx + 1] = sData[idx + 1];
        tData[idx + 2] = sData[idx + 2];
        tData[idx + 3] = sData[idx + 3];
      }
    }
  }
  
  targetCtx.putImageData(targetData, 0, 0);
}

function getDistanceToEdge(index, width, height, lineData) {
  const x = index % width;
  const y = Math.floor(index / width);
  
  const maxDist = 5;
  for (let d = 0; d <= maxDist; d++) {
    for (let dy = -d; dy <= d; dy += Math.max(1, d)) {
      for (let dx = -d; dx <= d; dx += Math.max(1, d)) {
        if (Math.abs(dx) !== d && Math.abs(dy) !== d) continue;
        
        const nx = x + dx;
        const ny = y + dy;
        
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        
        const nIdx = (ny * width + nx) * 4;
        if (lineData[nIdx] < 180) {
          return Math.sqrt(dx * dx + dy * dy);
        }
      }
    }
  }
  
  return maxDist + 1;
}

function floodFill(startX, startY, fillColorHex) {
  const imageData = colorCtx.getImageData(0, 0, colorCanvas.width, colorCanvas.height);
  const data = imageData.data;
  const width = colorCanvas.width;
  const height = colorCanvas.height;

  const fillColor = hexToRgb(fillColorHex);
  const startIdx = (startY * width + startX) * 4;
  const startColor = {
    r: data[startIdx],
    g: data[startIdx + 1],
    b: data[startIdx + 2]
  };

  if (startColor.r === fillColor.r && 
      startColor.g === fillColor.g && 
      startColor.b === fillColor.b) {
    return;
  }

  const tolerance = 50;
  const stack = [[startX, startY]];
  const visited = new Set();

  while (stack.length > 0) {
    const [x, y] = stack.pop();
    const key = `${x},${y}`;
    
    if (visited.has(key)) continue;
    if (x < 0 || x >= width || y < 0 || y >= height) continue;
    
    visited.add(key);
    const idx = (y * width + x) * 4;
    
    const dr = Math.abs(data[idx] - startColor.r);
    const dg = Math.abs(data[idx + 1] - startColor.g);
    const db = Math.abs(data[idx + 2] - startColor.b);
    
    if (dr > tolerance || dg > tolerance || db > tolerance) continue;

    const lineIdx = (y * width + x) * 4;
    const lineData = state.lineArtImageData.data;
    if (lineData[lineIdx] < 200) continue;
    
    data[idx] = fillColor.r;
    data[idx + 1] = fillColor.g;
    data[idx + 2] = fillColor.b;
    data[idx + 3] = 255;

    stack.push([x + 1, y]);
    stack.push([x - 1, y]);
    stack.push([x, y + 1]);
    stack.push([x, y - 1]);
  }

  colorCtx.putImageData(imageData, 0, 0);
  renderCombinedCanvas();
  saveHistory();
}

function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : { r: 255, g: 255, b: 255 };
}

function setTool(tool) {
  state.currentTool = tool;
  document.querySelectorAll('.tool-btn').forEach(btn => btn.classList.remove('active'));
  document.getElementById(tool + '-tool').classList.add('active');
}

function setColor(color) {
  state.currentColor = color;
  renderPalette();
}

function loadPalette() {
  fetch('/api/palettes')
    .then(res => res.json())
    .then(palettes => {
      if (palettes.length > 0) {
        state.palette = palettes[0].colors;
      } else {
        state.palette = [...defaultColors];
      }
      renderPalette();
    })
    .catch(() => {
      state.palette = [...defaultColors];
      renderPalette();
    });
}

function renderPalette() {
  const palette = document.getElementById('palette');
  palette.innerHTML = '';
  
  (state.palette || defaultColors).forEach((color, index) => {
    const swatch = document.createElement('div');
    swatch.className = 'color-swatch' + (color === state.currentColor ? ' active' : '');
    swatch.style.backgroundColor = color;
    swatch.addEventListener('click', () => setColor(color));
    palette.appendChild(swatch);
  });
}

function addColorToPalette(color) {
  if (!state.palette) state.palette = [...defaultColors];
  
  if (!state.palette.includes(color)) {
    state.palette.unshift(color);
    if (state.palette.length > 20) {
      state.palette.pop();
    }
    
    fetch('/api/palettes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ colors: state.palette, name: '我的调色板' })
    }).catch(() => {});
    
    renderPalette();
    showToast('颜色已添加');
  } else {
    showToast('颜色已存在');
  }
}

function saveHistory() {
  const imageData = colorCtx.getImageData(0, 0, colorCanvas.width, colorCanvas.height);
  state.imageHistory = state.imageHistory.slice(0, state.historyIndex + 1);
  state.imageHistory.push(imageData);
  state.historyIndex = state.imageHistory.length - 1;
  
  if (state.imageHistory.length > 20) {
    state.imageHistory.shift();
    state.historyIndex--;
  }
}

function undo() {
  if (state.historyIndex > 0) {
    state.historyIndex--;
    const imageData = state.imageHistory[state.historyIndex];
    colorCtx.putImageData(imageData, 0, 0);
    renderCombinedCanvas();
  } else {
    showToast('没有可撤销的操作');
  }
}

function clearColors() {
  colorCtx.fillStyle = '#FFFFFF';
  colorCtx.fillRect(0, 0, colorCanvas.width, colorCanvas.height);
  renderCombinedCanvas();
  saveHistory();
  showToast('已清除所有颜色');
}

function finishDrawing() {
  const resultCanvas = document.getElementById('result-canvas');
  const resultCtx = resultCanvas.getContext('2d');
  
  resultCanvas.width = workCanvas.width;
  resultCanvas.height = workCanvas.height;
  
  resultCtx.fillStyle = '#FFFFFF';
  resultCtx.fillRect(0, 0, resultCanvas.width, resultCanvas.height);
  resultCtx.drawImage(workCanvas, 0, 0);
  
  state.originalResultImageData = resultCtx.getImageData(0, 0, resultCanvas.width, resultCanvas.height);
  state.currentFilter = 'original';
  
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.classList.remove('active');
    if (btn.dataset.filter === 'original') {
      btn.classList.add('active');
    }
  });
  
  goToStep(4);
}

function applyFilter(filterName) {
  state.currentFilter = filterName;
  
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.classList.remove('active');
    if (btn.dataset.filter === filterName) {
      btn.classList.add('active');
    }
  });
  
  const resultCanvas = document.getElementById('result-canvas');
  const resultCtx = resultCanvas.getContext('2d');
  
  if (!state.originalResultImageData) return;
  
  const newData = new ImageData(
    new Uint8ClampedArray(state.originalResultImageData.data),
    state.originalResultImageData.width,
    state.originalResultImageData.height
  );
  
  switch (filterName) {
    case 'original':
      break;
    case 'oil':
      applyOilFilter(newData);
      break;
    case 'watercolor':
      applyWatercolorFilter(newData);
      break;
    case 'sketch':
      applySketchFilter(newData);
      break;
    case 'pixel':
      applyPixelFilter(newData);
      break;
    case 'vintage':
      applyVintageFilter(newData);
      break;
    case 'neon':
      applyNeonFilter(newData);
      break;
    default:
      break;
  }
  
  resultCtx.putImageData(newData, 0, 0);
  showToast('滤镜已应用');
}

function applyOilFilter(imageData) {
  const data = imageData.data;
  const width = imageData.width;
  const height = imageData.height;
  const radius = 3;
  const intensity = 20;
  
  const newData = new Uint8ClampedArray(data);
  
  for (let y = radius; y < height - radius; y++) {
    for (let x = radius; x < width - radius; x++) {
      const idx = (y * width + x) * 4;
      
      let totalR = 0, totalG = 0, totalB = 0, count = 0;
      
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nIdx = ((y + dy) * width + (x + dx)) * 4;
          totalR += data[nIdx];
          totalG += data[nIdx + 1];
          totalB += data[nIdx + 2];
          count++;
        }
      }
      
      const avgR = Math.floor(totalR / count);
      const avgG = Math.floor(totalG / count);
      const avgB = Math.floor(totalB / count);
      
      newData[idx] = Math.floor(avgR / intensity) * intensity + intensity / 2;
      newData[idx + 1] = Math.floor(avgG / intensity) * intensity + intensity / 2;
      newData[idx + 2] = Math.floor(avgB / intensity) * intensity + intensity / 2;
    }
  }
  
  for (let i = 0; i < newData.length; i++) {
    data[i] = newData[i];
  }
}

function applyWatercolorFilter(imageData) {
  const data = imageData.data;
  const width = imageData.width;
  const height = imageData.height;
  const radius = 2;
  
  const newData = new Uint8ClampedArray(data);
  
  for (let y = radius; y < height - radius; y++) {
    for (let x = radius; x < width - radius; x++) {
      const idx = (y * width + x) * 4;
      
      let totalR = 0, totalG = 0, totalB = 0, count = 0;
      
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nIdx = ((y + dy) * width + (x + dx)) * 4;
          totalR += data[nIdx];
          totalG += data[nIdx + 1];
          totalB += data[nIdx + 2];
          count++;
        }
      }
      
      newData[idx] = Math.floor(totalR / count);
      newData[idx + 1] = Math.floor(totalG / count);
      newData[idx + 2] = Math.floor(totalB / count);
    }
  }
  
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.min(255, newData[i] + 15);
    data[i + 1] = Math.min(255, newData[i + 1] + 15);
    data[i + 2] = Math.min(255, newData[i + 2] + 15);
  }
}

function applySketchFilter(imageData) {
  const data = imageData.data;
  const width = imageData.width;
  const height = imageData.height;
  
  const grayscale = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    grayscale[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x);
      
      const gx = -grayscale[idx - 1] + grayscale[idx + 1] +
                -grayscale[idx - width - 1] + grayscale[idx - width + 1] +
                -grayscale[idx + width - 1] + grayscale[idx + width + 1];
      
      const gy = -grayscale[idx - width] + grayscale[idx + width] +
                -grayscale[idx - width - 1] + grayscale[idx + width - 1] +
                -grayscale[idx - width + 1] + grayscale[idx + width + 1];
      
      const edge = 255 - Math.min(255, Math.sqrt(gx * gx + gy * gy) * 2);
      
      const dataIdx = idx * 4;
      data[dataIdx] = edge;
      data[dataIdx + 1] = edge;
      data[dataIdx + 2] = edge;
      data[dataIdx + 3] = 255;
    }
  }
}

function applyPixelFilter(imageData) {
  const data = imageData.data;
  const width = imageData.width;
  const height = imageData.height;
  const pixelSize = 8;
  
  const newData = new Uint8ClampedArray(data);
  
  for (let y = 0; y < height; y += pixelSize) {
    for (let x = 0; x < width; x += pixelSize) {
      let totalR = 0, totalG = 0, totalB = 0, count = 0;
      
      for (let dy = 0; dy < pixelSize && y + dy < height; dy++) {
        for (let dx = 0; dx < pixelSize && x + dx < width; dx++) {
          const idx = ((y + dy) * width + (x + dx)) * 4;
          totalR += newData[idx];
          totalG += newData[idx + 1];
          totalB += newData[idx + 2];
          count++;
        }
      }
      
      const avgR = Math.floor(totalR / count);
      const avgG = Math.floor(totalG / count);
      const avgB = Math.floor(totalB / count);
      
      for (let dy = 0; dy < pixelSize && y + dy < height; dy++) {
        for (let dx = 0; dx < pixelSize && x + dx < width; dx++) {
          const idx = ((y + dy) * width + (x + dx)) * 4;
          data[idx] = avgR;
          data[idx + 1] = avgG;
          data[idx + 2] = avgB;
        }
      }
    }
  }
}

function applyVintageFilter(imageData) {
  const data = imageData.data;
  
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    
    const newR = Math.min(255, r * 0.9 + 40);
    const newG = Math.min(255, g * 0.75 + 20);
    const newB = Math.min(255, b * 0.5 + 10);
    
    const gray = 0.299 * newR + 0.587 * newG + 0.114 * newB;
    const intensity = 1.2;
    const contrast = 1.1;
    
    data[i] = Math.min(255, Math.max(0, (gray - 128) * contrast + 128 + 30) * intensity);
    data[i + 1] = Math.min(255, Math.max(0, (gray * 0.9 - 128) * contrast + 128) * intensity);
    data[i + 2] = Math.min(255, Math.max(0, (gray * 0.7 - 128) * contrast + 128) * intensity);
  }
}

function applyNeonFilter(imageData) {
  const data = imageData.data;
  const width = imageData.width;
  const height = imageData.height;
  
  const original = new Uint8ClampedArray(data);
  
  const grayscale = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    grayscale[i] = 0.299 * original[idx] + 0.587 * original[idx + 1] + 0.114 * original[idx + 2];
  }
  
  const edgeData = new Uint8Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      
      const gx = -grayscale[idx - 1] + grayscale[idx + 1];
      const gy = -grayscale[idx - width] + grayscale[idx + width];
      
      const magnitude = Math.sqrt(gx * gx + gy * gy);
      edgeData[idx] = magnitude > 30 ? 1 : 0;
    }
  }
  
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const idx = (y * width + x);
      const dataIdx = idx * 4;
      
      if (edgeData[idx] === 1) {
        data[dataIdx] = 0;
        data[dataIdx + 1] = 255;
        data[dataIdx + 2] = 255;
        data[dataIdx + 3] = 255;
      } else {
        data[dataIdx] = Math.floor(original[dataIdx] * 0.6);
        data[dataIdx + 1] = Math.floor(original[dataIdx + 1] * 0.4);
        data[dataIdx + 2] = Math.floor(original[dataIdx + 2] * 0.8);
      }
    }
  }
}

function shareToPlatform(platform) {
  const resultCanvas = document.getElementById('result-canvas');
  const imageUrl = resultCanvas.toDataURL('image/png');
  const shareText = '我用手绘头像工坊制作了一张可爱的头像！快来试试吧！';
  const pageUrl = window.location.href;
  
  switch (platform) {
    case 'wechat':
      showShareModal(imageUrl, shareText);
      break;
    case 'weibo':
      const weiboUrl = `https://service.weibo.com/share/share.php?url=${encodeURIComponent(pageUrl)}&title=${encodeURIComponent(shareText)}&pic=${encodeURIComponent(imageUrl)}`;
      window.open(weiboUrl, '_blank', 'width=600,height=400');
      showToast('正在分享到微博...');
      break;
    case 'twitter':
      const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(pageUrl)}`;
      window.open(twitterUrl, '_blank', 'width=600,height=400');
      showToast('正在分享到Twitter...');
      break;
    case 'facebook':
      const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pageUrl)}&quote=${encodeURIComponent(shareText)}`;
      window.open(fbUrl, '_blank', 'width=600,height=400');
      showToast('正在分享到Facebook...');
      break;
    case 'copy':
      copyShareText(shareText, imageUrl);
      break;
  }
}

function showShareModal(imageUrl, shareText) {
  const modal = document.getElementById('share-modal');
  const qrcodeCanvas = document.getElementById('qrcode-canvas');
  
  qrcodeCanvas.innerHTML = '<div style="font-size: 40px;">📱</div><div style="font-size: 12px; margin-top: 10px;">微信扫码分享</div>';
  modal.classList.remove('hidden');
}

function copyShareText(text, imageUrl) {
  const shareInfo = `${text}\n图片: ${imageUrl.substring(0, 50)}...`;
  
  navigator.clipboard.writeText(shareInfo).then(() => {
    showToast('分享内容已复制到剪贴板');
  }).catch(() => {
    const textArea = document.createElement('textarea');
    textArea.value = shareInfo;
    document.body.appendChild(textArea);
    textArea.select();
    document.execCommand('copy');
    document.body.removeChild(textArea);
    showToast('分享内容已复制到剪贴板');
  });
}

function downloadResult() {
  const resultCanvas = document.getElementById('result-canvas');
  const link = document.createElement('a');
  link.download = '手绘头像_' + Date.now() + '.png';
  link.href = resultCanvas.toDataURL('image/png');
  link.click();
  showToast('图片已下载');
}

async function saveArtwork() {
  try {
    const resultCanvas = document.getElementById('result-canvas');
    const imageData = resultCanvas.toDataURL('image/png');
    
    const response = await fetch('/api/artworks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageData })
    });
    
    const result = await response.json();
    if (result.success) {
      showToast('作品已保存到作品集');
    } else {
      showToast('保存失败');
    }
  } catch (error) {
    showToast('保存失败');
  }
}

async function loadGallery() {
  const grid = document.getElementById('gallery-grid');
  grid.innerHTML = '';
  
  try {
    const response = await fetch('/api/artworks');
    const artworks = await response.json();
    
    if (artworks.length === 0) {
      grid.innerHTML = `
        <div class="gallery-empty" style="grid-column: 1 / -1;">
          <div class="icon">🖼️</div>
          <h3>还没有作品</h3>
          <p>快去创作你的第一个手绘头像吧！</p>
        </div>
      `;
      return;
    }
    
    artworks.forEach(artwork => {
      const item = document.createElement('div');
      item.className = 'gallery-item';
      item.innerHTML = `
        <img src="${artwork.image_data}" alt="作品">
        <button class="delete-btn" data-id="${artwork.id}">×</button>
      `;
      
      item.querySelector('.delete-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        deleteArtwork(artwork.id, item);
      });
      
      grid.appendChild(item);
    });
  } catch (error) {
    grid.innerHTML = `
      <div class="gallery-empty" style="grid-column: 1 / -1;">
        <div class="icon">❌</div>
        <h3>加载失败</h3>
        <p>请稍后重试</p>
      </div>
    `;
  }
}

async function deleteArtwork(id, element) {
  if (!confirm('确定要删除这个作品吗？')) return;
  
  try {
    await fetch('/api/artworks/' + id, { method: 'DELETE' });
    element.remove();
    showToast('作品已删除');
    
    if (document.querySelectorAll('.gallery-item').length === 0) {
      loadGallery();
    }
  } catch (error) {
    showToast('删除失败');
  }
}

function goToStep(step) {
  state.currentStep = step;
  
  document.querySelectorAll('.step').forEach(s => {
    const sNum = parseInt(s.dataset.step);
    s.classList.remove('active', 'completed');
    if (sNum < step) s.classList.add('completed');
    if (sNum === step) s.classList.add('active');
  });
  
  const sections = ['upload-section', 'processing-section', 'draw-section', 'result-section'];
  const sectionId = sections[step - 1];
  showSection(sectionId);
}

function showSection(sectionId) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.getElementById(sectionId).classList.add('active');
  state.currentSection = sectionId;
}

function switchNav(nav) {
  document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
  
  if (nav === 'create') {
    document.getElementById('nav-create').classList.add('active');
    if (state.currentStep === 1) {
      showSection('upload-section');
    } else if (state.currentStep === 2) {
      showSection('processing-section');
    } else if (state.currentStep === 3) {
      showSection('draw-section');
    } else if (state.currentStep === 4) {
      showSection('result-section');
    }
  } else {
    document.getElementById('nav-gallery').classList.add('active');
    showSection('gallery-section');
  }
}

function resetApp() {
  state.currentStep = 1;
  state.imageHistory = [];
  state.historyIndex = -1;
  state.originalImage = null;
  
  document.getElementById('photo-input').value = '';
  document.getElementById('upload-area').classList.remove('hidden');
  document.getElementById('preview-area').classList.add('hidden');
  
  goToStep(1);
  switchNav('create');
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.remove('hidden');
  
  setTimeout(() => {
    toast.classList.add('hidden');
  }, 2000);
}

document.addEventListener('DOMContentLoaded', init);
