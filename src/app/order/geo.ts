export type Point = { lat: number; lng: number };
export type Pixel = { x: number; y: number };

// OpenStreetMap tiles use Web Mercator, with 256 pixels per tile.
export function project(p: Point, zoom: number): Pixel {
  const size = 256 * 2 ** zoom;
  return { x: (p.lng + 180) / 360 * size,
    y: (1 - Math.asinh(Math.tan(p.lat * Math.PI / 180)) / Math.PI) * size / 2 };
}

export function unproject(p: Pixel, zoom: number): Point {
  const size = 256 * 2 ** zoom;
  return { lng: p.x / size * 360 - 180,
    lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * p.y / size))) * 180 / Math.PI };
}

export function position(path: Pixel[], progress: number) {
  const lengths = path.slice(1).map((p,i) => Math.hypot(p.x - path[i].x, p.y - path[i].y));
  let remaining = Math.max(0, progress) * lengths.reduce((a,b) => a+b, 0);
  for (const [i,length] of lengths.entries()) {
    if (length && remaining < length) {
      const a = path[i], b = path[i+1];
      return { x: a.x + (b.x-a.x)*remaining/length, y: a.y + (b.y-a.y)*remaining/length };
    }
    remaining -= length;
  }
  return path[path.length-1];
}

export function nearby(start: Point, pin: Point) {
  return Math.hypot(start.lat-pin.lat, start.lng-pin.lng) < 0.6;
}

