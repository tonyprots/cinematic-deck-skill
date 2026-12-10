// Canvas2D material studies. Coordinates and seeds stay in material space.
window.engraving = (() => {
  function random(seed) {
    let value = seed >>> 0;
    return () => {
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function grain(width, height, seed, rgb, amplitude) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    const pixels = context.createImageData(width, height);
    const next = random(seed);
    for (let y = 0; y < height; y++) {
      let fibre = 0;
      for (let x = 0; x < width; x++) {
        fibre = fibre * .74 + (next() - .5) * .26;
        const offset = (y * width + x) * 4;
        const tone = (next() - .5 + fibre) * amplitude;
        for (let c = 0; c < 3; c++) pixels.data[offset+c] = rgb[c]+tone;
        pixels.data[offset+3] = 255;
      }
    }
    context.putImageData(pixels, 0, 0);
    return canvas;
  }

  function rose(context, radius, span, cycles, pitch, lines) {
    const samples = Math.max(500, cycles * 32);
    for (let line = 0; line < lines; line++) {
      context.beginPath();
      for (let i = 0; i <= samples; i++) {
        const a = 2*Math.PI*i/samples;
        const r = radius + line*pitch + span*Math.sin(cycles*a + line*.14);
        const x = r*Math.cos(a), y = r*Math.sin(a);
        if (i) context.lineTo(x,y); else context.moveTo(x,y);
      }
      context.stroke();
    }
  }
  return {random, grain, rose};
})();
