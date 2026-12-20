import { Action } from '../design-system/actions'
import {useEffect,useRef,useState} from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import cities from './cities'

export default function Satellite({groups,active,select,fallback}:{
  groups:Map<string,unknown[]>,active:string,select:(city:string)=>void,fallback:()=>void
}){
  const root=useRef<HTMLDivElement>(null)
  const mapRef=useRef<L.Map|null>(null)
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    const map=L.map(root.current!,{minZoom:2,maxZoom:17,attributionControl:true}).setView([34,106],4)
    mapRef.current=map
    const layer=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{
      attribution:'<a href="https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9">Esri World Imagery</a> · Maxar · Earthstar Geographics · GIS User Community'
    })
    let loaded=false
    const timer=setTimeout(()=>{if(!loaded)setFailed(true)},7500)
    layer.on('tileload',()=>{loaded=true;setFailed(false)})
    layer.on('load',()=>{if(!loaded)setFailed(true)})
    layer.addTo(map)
    const observer=new ResizeObserver(()=>map.invalidateSize())
    observer.observe(root.current!)
    return ()=>{clearTimeout(timer);observer.disconnect();layer.off('tileload');layer.off('load');map.remove();mapRef.current=null}
  },[])
  useEffect(()=>{
    const map=mapRef.current!
    const markers=L.layerGroup().addTo(map)
    for(const [city,people] of groups){
      const loc=cities[city.replace(/市$/,'')]
      if(!loc)continue
      const pin=L.circleMarker([loc[2],loc[1]],{
        radius:city===active?10:6,color:'white',weight:2,fillColor:city===active?'#f59e0b':'#2563eb',fillOpacity:1
      }).addTo(markers)
      const label=document.createElement('span')
      label.textContent=city+' · '+people.length
      pin.bindTooltip(label,{permanent:city===active||people.length>=3,direction:'top',offset:[0,-8],interactive:true})
      const focus=()=>{
        select(city)
        document.getElementById('directory')?.scrollTo(0,0)
        map.flyTo(pin.getLatLng(),Math.max(7,map.getZoom()),{duration:.65,animate:!matchMedia('(prefers-reduced-motion:reduce)').matches})
      }
      pin.on('click',focus)
      pin.getTooltip()?.on('click',focus)
    }
    return ()=>{markers.remove()}
  },[groups,active,select])
  return <>
    <div ref={root} style={{height:'100%',isolation:'isolate',background:'#253e57'}} aria-label="卫星影像地图"/>
    <Action className="map-reset" onClick={()=>failed?fallback():mapRef.current?.setView([34,106],4)}>{failed?'卫星影像加载失败 · 使用本地热力图':'回到全国'}</Action>
  </>
}
