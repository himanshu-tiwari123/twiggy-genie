import { useEffect, useRef, useState } from "react";
import { Icon } from "../brand";
import { nearby, position, project, unproject, type Point } from "./geo";
import { deliverySeconds, stageSeconds } from "@/services/lifecycle";

type Props = { start: Point; address: string; elapsed: number; status: string };
const height = 310;
let lastRequest = 0;

export function DeliveryMap({start, address, elapsed, status}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width,setWidth] = useState(0);
  const [pin,setPin] = useState<Point>();
  const [road,setRoad] = useState<Point[]>([]);
  const [zoomBy,setZoomBy] = useState(0);
  const [note,setNote] = useState("");
  const [pending,setPending] = useState(false);
  const [offline,setOffline] = useState(false);
  const moving = status === "OUT_FOR_DELIVERY";
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const route = [start, ...road, ...(pin ? [pin] : [])];
  const points = route.map(p => project(p, 0));
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const left = Math.min(...xs), top = Math.min(...ys);
  const dx = Math.max(...xs)-left, dy = Math.max(...ys)-top;
  const fit = Math.floor(Math.log2(Math.min(Math.max(1,width-90)/(dx || .0001), (height-100)/(dy || .0001))));
  const zoom = Math.max(9,Math.min(18,(pin ? Math.min(16,fit) : 12) + zoomBy));
  const x0 = (left+dx/2)*2**zoom-width/2, y0 = (top+dy/2)*2**zoom-height/2;
  const line = points.map(p => ({x:p.x*2**zoom-x0,y:p.y*2**zoom-y0}));
  const progress = moving ? Math.min(1, 1 - (deliverySeconds - elapsed) / stageSeconds) : 0;
  const rider = position(line,progress);
  const tiles = [];
  for(let x=Math.floor(x0/256);width && x*256<x0+width;x++) {
    for(let y=Math.floor(y0/256);y*256<y0+height;y++) {
      const url = "https://tile.openstreetmap.org/"+zoom+"/"+x+"/"+y+".png";
      tiles.push(<div key={url} className="map-tile" style={{left:x*256-x0,top:y*256-y0}}>
        {/* Native tile requests preserve the map provider's caching and attribution rules. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} width="256" height="256" alt="" draggable={false} onError={()=>setOffline(true)}/>
      </div>);
    }
  }
  function choose(p: Point) {
    if (!nearby(start,p)) return setNote("That pin is outside the delivery area.");
    setPin(p); setRoad([]); setZoomBy(0); setNote("");
  }
  function locate() {
    if (!navigator.geolocation) return setNote("Location unavailable. Tap the map to set your pin.");
    setPending(true);
    navigator.geolocation.getCurrentPosition(({coords})=>{
      setPending(false); choose({lat:coords.latitude,lng:coords.longitude});
    },()=>{setPending(false);setNote("Location unavailable. Tap the map to set your pin.");},{timeout:8000});
  }
  async function roads() {
    if (!pin || pending || Date.now()-lastRequest<1100) return;
    lastRequest=Date.now();
    setPending(true); setNote("");
    try {
      const ends = [start,pin].map(p=>p.lng.toFixed(5)+","+p.lat.toFixed(5)).join(";");
      const res = await fetch("https://routing.openstreetmap.de/routed-car/route/v1/driving/"+ends+"?overview=simplified&geometries=geojson",
        {signal:AbortSignal.timeout(8500)});
      if (!res.ok) throw Error();
      const coords = (await res.json()).routes?.[0]?.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length<2 || coords.length>10000 ||
        !coords.every(p=>Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && nearby(start,{lng:p[0],lat:p[1]}))) throw Error();
      setRoad(coords.map(([lng,lat])=>({lng,lat}))); setZoomBy(0);
    } catch {setNote("Road route unavailable. Showing a direct line.");}
    finally {setPending(false);}
  }
  return <div className="delivery">
    <div ref={box} className="map" style={{height}}>
      <div className="map-surface" onClick={e=>{
        if (pending || offline) return;
        const bounds=e.currentTarget.getBoundingClientRect();
        choose(unproject({x:x0+e.clientX-bounds.left,y:y0+e.clientY-bounds.top},zoom));
      }}>
        {tiles}
        <svg width="100%" height="100%" aria-hidden="true">
          <polyline points={line.map(p=>p.x+","+p.y).join(" ")} fill="none" stroke="white" strokeWidth="8"/>
          <polyline points={line.map(p=>p.x+","+p.y).join(" ")} fill="none" stroke="#d94a18" strokeWidth="4" strokeDasharray={road.length ? undefined : "7 5"}/>
        </svg>
        <span className="marker" title="Restaurant" style={{left:line[0].x,top:line[0].y}}><Icon name="bag"/></span>
        {pin && <span className="marker drop" title="Delivery pin" style={{left:line.at(-1)!.x,top:line.at(-1)!.y}}><Icon name="pin"/></span>}
        {pin && moving && <span className="courier" title="Estimated rider position" style={{left:rider.x,top:rider.y}}>🛵</span>}
      </div>
      <div className="zoom"><button aria-label="Zoom in" disabled={zoom>=18} onClick={()=>setZoomBy(zoomBy+1)}>+</button>
        <button aria-label="Zoom out" disabled={zoom<=9} onClick={()=>setZoomBy(zoomBy-1)}>−</button></div>
      <small className="attribution"><a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · <a href="https://www.openstreetmap.org/fixthemap">Fix the map</a>{!!road.length && " · OSRM / FOSSGIS"}</small>
    </div>
    <div className="map-tools">
      <b><Icon name="pin"/> {address}</b>
      <p>{pin ? (road.length ? "Road route" : "Direct line") + " · Estimated rider position" : "Tap the map to mark this delivery address."}</p>
      <button disabled={pending} onClick={locate}>Use my location</button>
      {pin && !road.length && <button disabled={pending} onClick={roads}>Show road route</button>}
      {pin && <button disabled={pending} onClick={()=>{setPin(undefined);setRoad([]);setZoomBy(0);setNote("");}}>Reset pin</button>}
      {pin && !road.length && <p>Road routing shares both pins with routing.openstreetmap.de.</p>}
      <p role="status">{pending ? "Locating…" : note || (offline ? "Map tiles unavailable. Order updates are still live." : "")}</p>
    </div>
  </div>;
}

