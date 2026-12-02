import { terrainRelief, drawTerrain } from './personal-terrain.mjs';

let surface, context;
self.onmessage = (event) => {
  const { angle, width, height, pixelsX, pixelsY } = event.data;
  try {
    surface ??= new OffscreenCanvas(pixelsX, pixelsY);
    if (surface.width !== pixelsX) surface.width = pixelsX;
    if (surface.height !== pixelsY) surface.height = pixelsY;
    context ??= surface.getContext('2d');
    context.setTransform(pixelsX / width, 0, 0, pixelsY / height, 0, 0);
    drawTerrain(context, width, height, angle, terrainRelief());
    const image = surface.transferToImageBitmap();
    self.postMessage({ image, angle }, [image]);
  } catch {
    self.postMessage({ fallback: true });
  }
};
