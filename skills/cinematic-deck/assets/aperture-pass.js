// An actual hole in a foreground plate reveals an independently rendered world.
// region = [left, top, width, height] in normalised source-image coordinates.
function createAperturePass(image, {region, dark = 0.12, solid = 0.42}) {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!width || !height || !(0 <= dark && dark < solid && solid <= 1)) {
    throw new RangeError('Decode the plate and supply ordered luminance thresholds.');
  }
  const [left, top, spanX, spanY] = region;
  if (![left, top, spanX, spanY].every(Number.isFinite) ||
      left < 0 || top < 0 || spanX <= 0 || spanY <= 0 ||
      left + spanX > 1 || top + spanY > 1) throw new RangeError('Invalid aperture region.');

  const plate = document.createElement('canvas');
  plate.width = width;
  plate.height = height;
  const g = plate.getContext('2d');
  g.drawImage(image, 0, 0, width, height);
  const x = Math.floor(left * width), y = Math.floor(top * height);
  const w = Math.ceil((left + spanX) * width) - x;
  const h = Math.ceil((top + spanY) * height) - y;
  const area = g.getImageData(x, y, w, h), rgba = area.data;
  for (let i = 0; i < rgba.length; i += 4) {
    const luminance = (0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]) / 255;
    const u = Math.min(1, Math.max(0, (luminance - dark) / (solid - dark)));
    rgba[i + 3] = Math.round(rgba[i + 3] * u * u * (3 - 2 * u));
  }
  g.putImageData(area, x, y);
  const opening = [left + spanX / 2, top + spanY / 2];
  return {
    plate, opening,
    draw(ctx, paintInside, {width: viewWidth, height: viewHeight, zoom = 1, aim = opening}) {
      const scale = Math.max(viewWidth / width, viewHeight / height) * zoom;
      ctx.save();
      try { paintInside(ctx, viewWidth, viewHeight); } finally { ctx.restore(); }
      ctx.drawImage(plate, viewWidth / 2 - aim[0] * width * scale,
        viewHeight / 2 - aim[1] * height * scale, width * scale, height * scale);
    }
  };
}
