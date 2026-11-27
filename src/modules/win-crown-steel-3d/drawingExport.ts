/**
 * 高清工程图纸 PNG 导出工具
 * 将当前 SVG CAD 工程图渲染到高分辨率 Canvas，并在顶部与底部自动加盖
 * 「FOR DISCUSSION ONLY · 仅供内部讨论与现场核对」警示水印后下载为 PNG。
 */
export async function exportSvgDrawingToWatermarkedPng(
  svgElement: SVGSVGElement | null,
  fileNameBase: string,
  sheetSubtitle: string
): Promise<void> {
  if (!svgElement) return;

  const viewBox = svgElement.viewBox.baseVal;
  const srcW = viewBox && viewBox.width > 0 ? viewBox.width : svgElement.clientWidth || 1600;
  const srcH = viewBox && viewBox.height > 0 ? viewBox.height : svgElement.clientHeight || 1000;

  // 高清 2x 输出分辨率（保证文字与细线在打印和移动端放大时清晰锐利）
  const targetWidth = 2400;
  const scale = targetWidth / srcW;
  const drawingHeight = Math.round(srcH * scale);
  const topBannerH = 74;
  const bottomBannerH = 66;
  const totalHeight = drawingHeight + topBannerH + bottomBannerH;

  // 克隆 SVG 并注入显式命名空间与基础字体回退，确保无外部字体依赖导致渲染偏移
  const cloned = svgElement.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('width', String(targetWidth));
  cloned.setAttribute('height', String(drawingHeight));

  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent = `
    text { font-family: "IBM Plex Mono", "Plus Jakarta Sans", "PingFang SC", "Microsoft YaHei", sans-serif; }
  `;
  cloned.insertBefore(styleEl, cloned.firstChild);

  const svgString = new XMLSerializer().serializeToString(cloned);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = (err) => reject(err);
      el.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = totalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 1. 深空工程底色
    ctx.fillStyle = '#0B1210';
    ctx.fillRect(0, 0, targetWidth, totalHeight);

    // 2. 顶部醒目琥珀色警示水印条
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(0, 0, targetWidth, topBannerH);
    ctx.fillStyle = '#1A1204';
    ctx.font = '700 28px "Plus Jakarta Sans", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'FOR DISCUSSION ONLY · 仅供内部讨论与现场核对（21柱位基础布局 VERIFIED · 构件规格与实测微调 PENDING）',
      targetWidth / 2,
      topBannerH / 2
    );

    // 3. 中央高清 CAD 图纸主体
    ctx.drawImage(img, 0, topBannerH, targetWidth, drawingHeight);

    // 4. 底部警示水印与出图时间戳条
    const bottomY = topBannerH + drawingHeight;
    ctx.fillStyle = '#141E1A';
    ctx.fillRect(0, bottomY, targetWidth, bottomBannerH);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, bottomY + 1.5);
    ctx.lineTo(targetWidth, bottomY + 1.5);
    ctx.stroke();

    ctx.fillStyle = '#FBBF24';
    ctx.font = '700 24px "Plus Jakarta Sans", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'FOR DISCUSSION ONLY · 仅供内部讨论与现场核对',
      36,
      bottomY + bottomBannerH / 2
    );

    ctx.fillStyle = '#9FB3AA';
    ctx.font = '500 20px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    const ts = new Date().toLocaleString('zh-CN', { hour12: false });
    ctx.fillText(
      `${sheetSubtitle}  |  导出时间: ${ts}`,
      targetWidth - 36,
      bottomY + bottomBannerH / 2
    );

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png', 1.0)
    );
    if (!pngBlob) return;

    const pngUrl = URL.createObjectURL(pngBlob);
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `${fileNameBase}_${new Date().toISOString().slice(0, 10)}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(pngUrl);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
