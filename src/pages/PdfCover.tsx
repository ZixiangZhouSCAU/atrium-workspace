import {useEffect,useRef} from 'react'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { assetUrl } from '../api'

export default function PdfCover({path}:{path:string}){
  const ref=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const canvas=ref.current!
    canvas.hidden=true
    let disposed=false
    let task:import('pdfjs-dist').PDFDocumentLoadingTask|undefined
    async function draw(){
      const pdf=await import('pdfjs-dist')
      if(disposed)return
      pdf.GlobalWorkerOptions.workerSrc=worker
      task=pdf.getDocument({url:assetUrl(path),isEvalSupported:false})
      const doc=await task.promise
      const page=await doc.getPage(1)
      if(disposed)return
      const viewport=page.getViewport({scale:128/page.getViewport({scale:1}).width})
      canvas.width=viewport.width
      canvas.height=viewport.height
      await page.render({canvas,viewport}).promise
      if(!disposed)canvas.hidden=false
    }
    const observer=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting)return
      observer.disconnect()
      draw().catch(()=>{}).finally(()=>{void task?.destroy();task=undefined})
    })
    observer.observe(canvas.parentElement!)
    return ()=>{disposed=true;observer.disconnect();void task?.destroy();task=undefined}
  },[path])
  return <canvas ref={ref} aria-label="PDF 首页" style={{float:'left',width:42,maxHeight:64,objectFit:'contain',marginRight:12}}/>
}
