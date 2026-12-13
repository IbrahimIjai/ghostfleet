import {cells,coordinate,occupied,SIZE} from "@ghostfleet/game"
import {Fragment} from "react"
import {cn} from "~/lib/utils"

type BoardProps={
  name:string
  mask?:bigint
  shots?:bigint
  hits?:bigint
  preview?:bigint
  pending?:number
  selected?:number
  onSelect?:(cell:number)=>void
  onPreview?:(cell?:number)=>void
}
export function Board({name,mask=0n,shots=0n,hits=0n,preview=0n,pending,selected,onSelect,onPreview}:BoardProps){
  return <div className="gridboard" role="group" aria-label={name} onMouseLeave={()=>onPreview?.(undefined)}>
    <span/>{cells.slice(0,SIZE).map(n=><span key={n}>{n+1}</span>)}
    {cells.map(cell=>{
      const used=occupied(shots,cell)
      const state=pending===cell?"pending":occupied(hits,cell)?"hit":used?"miss":occupied(mask,cell)?"ship":occupied(preview,cell)?"preview":selected===cell?"selected":"unknown"
      return <Fragment key={cell}>
        {cell%SIZE===0&&<span>{coordinate(cell)[0]}</span>}
        <button type="button" className={cn("tile",state)} aria-label={`${coordinate(cell)} ${state}`} disabled={!onSelect||used} onClick={()=>onSelect?.(cell)} onFocus={()=>onPreview?.(cell)} onBlur={()=>onPreview?.(undefined)} onMouseEnter={()=>onPreview?.(cell)}>
          {state==="hit"?"×":state==="miss"?"•":state==="pending"?"…":state==="selected"?"+":""}
        </button>
      </Fragment>
    })}
  </div>
}
