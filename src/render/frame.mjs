const colors = {
  edge: "#ac9c80",
  mounting: "#d8c9ad",
  silk: "#cbb995",
  seam: "#b8a584",
  paper: "#f5edda",
  frontispiece: "#ede1c8",
  tail: "#eee4cf",
  rod: "#635243",
  rodBand: "#8b7357",
};

function drawHanging(fill) {
  fill(colors.edge, 8, 0, 234, 590);
  fill(colors.mounting, 9, 1, 232, 588);

  // 天頭、地頭與畫心交接處的裱綾。
  fill(colors.silk, 9, 1, 232, 61);
  fill(colors.seam, 9, 62, 232, 2);
  fill(colors.seam, 9, 544, 232, 2);
  fill(colors.silk, 9, 546, 232, 43);

  fill(colors.edge, 29, 75, 192, 458);
  fill(colors.paper, 30, 76, 190, 456);

  // 底軸與兩側軸頭。
  fill(colors.rod, 0, 583, 250, 17);
  fill(colors.rodBand, 9, 585, 232, 3);
  fill(colors.seam, 10, 583, 2, 17);
  fill(colors.seam, 238, 583, 2, 17);
}

function drawScroll(fill) {
  fill(colors.edge, 9, 6, 882, 268);
  fill(colors.mounting, 10, 7, 880, 266);
  fill(colors.seam, 10, 24, 880, 232);

  // 橫卷由右展開，右側是引首，左側是拖尾。
  fill(colors.tail, 10, 25, 160, 230);
  fill(colors.paper, 171, 25, 542, 230);
  fill(colors.frontispiece, 714, 25, 176, 230);

  fill(colors.rod, 0, 0, 13, 280);
  fill(colors.rodBand, 8, 7, 2, 266);
  fill(colors.silk, 882, 7, 8, 266);
  fill(colors.rod, 890, 6, 10, 268);
}

const frames = {
  hanging: { width: 250, height: 600, draw: drawHanging },
  scroll: { width: 900, height: 280, draw: drawScroll },
};

export function renderFrame(canvas, kind, availableWidth, availableHeight) {
  const { width, height, draw } = frames[kind];
  const scale = Math.min(availableWidth / width, availableHeight / height);
  const displayWidth = width * scale;
  const displayHeight = height * scale;
  const pixelRatio = window.devicePixelRatio;

  canvas.style.width = `${displayWidth}px`;
  canvas.style.height = `${displayHeight}px`;
  canvas.width = Math.max(1, Math.round(displayWidth * pixelRatio));
  canvas.height = Math.max(1, Math.round(displayHeight * pixelRatio));

  const context = canvas.getContext("2d");
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  draw((color, x, y, w, h) => {
    context.fillStyle = color;
    context.fillRect(x, y, w, h);
  });
  if (kind === "hanging") {
    const coreWidth = Math.max(1, Math.floor(Math.min(canvas.width * 190 / width, canvas.height * 190 / height)));
    return {
      x: Math.round(canvas.width * 30 / width),
      y: Math.round(canvas.height * 76 / height),
      width: coreWidth,
      height: Math.floor(coreWidth * 2.4),
    };
  }
}
