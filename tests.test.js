const assert = require('assert');

const TEST_WIDTH = 100;
const TEST_HEIGHT = 100;

function createTestImage(width, height, pattern) {
  const imageData = {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4)
  };
  
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const color = pattern(x, y, width, height);
      imageData.data[idx] = color.r;
      imageData.data[idx + 1] = color.g;
      imageData.data[idx + 2] = color.b;
      imageData.data[idx + 3] = 255;
    }
  }
  
  return imageData;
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

  return result;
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

function isSafeToDraw(x, y, radius, margin, lineArtData, width, height) {
  if (!lineArtData) return true;
  
  const lineData = lineArtData;
  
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

function getDistanceToEdge(x, y, width, height, lineData) {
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

function calculateOutputSize(imgWidth, imgHeight, maxSize) {
  let width = imgWidth;
  let height = imgHeight;
  
  if (width > maxSize || height > maxSize) {
    const ratio = Math.min(maxSize / width, maxSize / height);
    width = Math.floor(width * ratio);
    height = Math.floor(height * ratio);
  }
  
  return { width, height };
}

function runTests() {
  let passed = 0;
  let failed = 0;
  
  console.log('\n========================================');
  console.log('  🧪 手绘头像工坊 - 单元测试');
  console.log('========================================\n');
  
  try {
    console.log('📷 测试组1: 光照补偿 (直方图均衡化)');
    
    const uniformGrayscale = new Uint8Array(TEST_WIDTH * TEST_HEIGHT).fill(128);
    const result1 = equalizeHistogram(uniformGrayscale, TEST_WIDTH, TEST_HEIGHT);
    const originalValue = uniformGrayscale[0];
    const resultValue = result1[0];
    const allSame = result1.every(v => v === resultValue);
    assert.strictEqual(allSame, true, '均匀灰度均衡化后所有像素应相同');
    console.log('  ✅ 均匀灰度图像测试通过 (全相同值保持一致)');
    passed++;
    
    const lowContrast = new Uint8Array(TEST_WIDTH * TEST_HEIGHT);
    for (let i = 0; i < lowContrast.length; i++) {
      lowContrast[i] = 100 + Math.floor(Math.random() * 50);
    }
    const result2 = equalizeHistogram(lowContrast, TEST_WIDTH, TEST_HEIGHT);
    let min = 255, max = 0;
    for (let i = 0; i < result2.length; i++) {
      if (result2[i] < min) min = result2[i];
      if (result2[i] > max) max = result2[i];
    }
    assert.ok(min < 50, '均衡化后应包含暗像素');
    assert.ok(max > 200, '均衡化后应包含亮像素');
    console.log('  ✅ 低对比度图像增强测试通过');
    passed++;
    
    const lightGradient = (x, y, w, h) => {
      const brightness = 50 + (x / w) * 150;
      return { r: brightness, g: brightness, b: brightness };
    };
    const gradientImage = createTestImage(TEST_WIDTH, TEST_HEIGHT, lightGradient);
    const edgeResult1 = detectEdges(gradientImage, TEST_WIDTH, TEST_HEIGHT);
    
    const horizontalLine = (x, y, w, h) => {
      if (y === h / 2) return { r: 0, g: 0, b: 0 };
      return { r: 200 + (x / w) * 50, g: 200 + (x / w) * 50, b: 200 + (x / w) * 50 };
    };
    const lineImage = createTestImage(TEST_WIDTH, TEST_HEIGHT, horizontalLine);
    const edgeResult2 = detectEdges(lineImage, TEST_WIDTH, TEST_HEIGHT);
    
    let edgeCount = 0;
    for (let y = 0; y < TEST_HEIGHT; y++) {
      for (let x = 0; x < TEST_WIDTH; x++) {
        const idx = (y * TEST_WIDTH + x) * 4;
        if (edgeResult2[idx] === 0) edgeCount++;
      }
    }
    assert.ok(edgeCount > 50, '应检测到水平边缘线');
    console.log('  ✅ 光照不均下边缘检测测试通过');
    passed++;
    
    console.log('\n🖌️ 测试组2: 颜色溢出限制 (边界检测)');
    
    const sharpEdge = (x, y, w, h) => {
      if (x === 50) return { r: 0, g: 0, b: 0 };
      return { r: 255, g: 255, b: 255 };
    };
    const edgeImage = createTestImage(TEST_WIDTH, TEST_HEIGHT, sharpEdge);
    const lineArt = detectEdges(edgeImage, TEST_WIDTH, TEST_HEIGHT);
    
    let edgePositions = [];
    for (let x = 40; x <= 60; x++) {
      for (let y = 40; y <= 60; y++) {
        const idx = (y * TEST_WIDTH + x) * 4;
        if (lineArt[idx] < 100) {
          edgePositions.push({ x, y });
        }
      }
    }
    assert.ok(edgePositions.length > 0, '应检测到边缘像素');
    console.log(`  ✅ 边缘检测成功，检测到 ${edgePositions.length} 个边缘像素`);
    passed++;
    
    if (edgePositions.length > 0) {
      const edgePoint = edgePositions[0];
      const onEdge = isSafeToDraw(edgePoint.x, edgePoint.y, 5, 2, lineArt, TEST_WIDTH, TEST_HEIGHT);
      assert.strictEqual(onEdge, false, '边缘像素位置应禁止绘制');
      console.log('  ✅ 边缘像素位置禁止绘制测试通过');
      passed++;
    }
    
    const insideSafe = isSafeToDraw(20, 50, 5, 2, lineArt, TEST_WIDTH, TEST_HEIGHT);
    assert.strictEqual(insideSafe, true, '远离边缘的区域应允许绘制');
    console.log('  ✅ 远离边缘区域安全绘制测试通过');
    passed++;
    
    const outsideSafe = isSafeToDraw(80, 50, 5, 2, lineArt, TEST_WIDTH, TEST_HEIGHT);
    assert.strictEqual(outsideSafe, true, '另一侧远离边缘也应允许绘制');
    console.log('  ✅ 另一侧远离边缘安全绘制测试通过');
    passed++;
    
    if (edgePositions.length > 0) {
      const edgePoint = edgePositions[0];
      const distNear = getDistanceToEdge(edgePoint.x + 2, edgePoint.y, TEST_WIDTH, TEST_HEIGHT, lineArt);
      assert.ok(distNear <= 3, '靠近边缘的像素距离应较小');
      console.log('  ✅ 距离计算 - 靠近边界测试通过');
      passed++;
    }
    
    const distFar = getDistanceToEdge(10, 50, TEST_WIDTH, TEST_HEIGHT, lineArt);
    assert.ok(distFar >= 3, '远离边缘的像素距离应较大');
    console.log('  ✅ 距离计算 - 远离边界测试通过');
    passed++;
    
    console.log('\n🖼️ 测试组3: 导出尺寸 (分辨率控制)');
    
    const smallSize = calculateOutputSize(500, 400, 1600);
    assert.strictEqual(smallSize.width, 500, '小尺寸图片应保持原宽');
    assert.strictEqual(smallSize.height, 400, '小尺寸图片应保持原高');
    console.log('  ✅ 小尺寸图片保持测试通过');
    passed++;
    
    const largeSize1 = calculateOutputSize(2000, 1500, 1600);
    assert.strictEqual(largeSize1.width, 1600, '宽图宽度应限制为maxSize');
    assert.strictEqual(largeSize1.height, 1200, '宽图高度应按比例缩小');
    console.log('  ✅ 超宽图片等比缩放宽测试通过');
    passed++;
    
    const largeSize2 = calculateOutputSize(1200, 2000, 1600);
    assert.strictEqual(largeSize2.height, 1600, '高图高度应限制为maxSize');
    assert.strictEqual(largeSize2.width, 960, '高图宽度应按比例缩小');
    console.log('  ✅ 超高图片等比缩放高测试通过');
    passed++;
    
    const squareLarge = calculateOutputSize(2000, 2000, 1600);
    assert.strictEqual(squareLarge.width, 1600, '正方形宽度应为1600');
    assert.strictEqual(squareLarge.height, 1600, '正方形高度应为1600');
    console.log('  ✅ 正方形图片缩放测试通过');
    passed++;
    
    const testMaxSize = 1600;
    const testSizes = [
      [1920, 1080],
      [2560, 1440],
      [3000, 3000],
      [4000, 3000]
    ];
    
    for (const [w, h] of testSizes) {
      const result = calculateOutputSize(w, h, testMaxSize);
      assert.ok(result.width <= testMaxSize, '宽度不应超过maxSize');
      assert.ok(result.height <= testMaxSize, '高度不应超过maxSize');
      
      const originalRatio = w / h;
      const resultRatio = result.width / result.height;
      const diff = Math.abs(originalRatio - resultRatio);
      assert.ok(diff < 0.01, '应保持宽高比');
    }
    console.log('  ✅ 多种尺寸缩放与宽高比测试通过');
    passed++;
    
    console.log('\n========================================');
    console.log(`  ✨ 测试完成: ${passed} 通过, ${failed} 失败`);
    console.log('========================================\n');
    
    return passed;
    
  } catch (error) {
    console.log(`\n  ❌ 测试失败: ${error.message}`);
    console.log(error.stack);
    failed++;
    
    console.log('\n========================================');
    console.log(`  测试结果: ${passed} 通过, ${failed} 失败`);
    console.log('========================================\n');
    
    process.exit(1);
  }
}

runTests();
