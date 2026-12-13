import {complete,draftMask,type Fleet,LENGTHS,point,type Ship} from "@ghostfleet/game"
import {LockKeyhole,RotateCw,Undo2} from "lucide-react"
import {useState} from "react"
import {Button} from "~/components/ui/button"
import {Board} from "./board"

export function Placement({submit,busy=false}:{submit?:(ships:Fleet)=>void;busy?:boolean}){
  const [ships,setShips]=useState<Ship[]>([])
  const [vertical,setVertical]=useState(false)
  const [hover,setHover]=useState<number>()
  const [error,setError]=useState("")
  const mask=draftMask(ships)
  const full=complete(ships)
  function candidate(cell:number){return [...ships,{...point(cell),vertical}]}
  function place(cell:number){
    try{
      const next=candidate(cell)
      draftMask(next)
      setShips(next)
      setError("")
      setHover(undefined)
    }catch{setError("Choose a clear path inside the grid.")}
  }
  let preview=0n
  if(hover!==undefined&&!full){
    try{preview=draftMask(candidate(hover)) ^ mask}catch{preview=0n}
  }
  return <div className="placement">
    <Board name="Deployment grid" mask={mask} preview={preview} onSelect={busy||full?undefined:place} onPreview={setHover}/>
    <div>
      <p className="eyebrow">{submit?"Private deployment":"Practice grid"}</p>
      <h2>{full?"Fleet positioned":`Place ship ${ships.length+1} of 3`}</h2>
      <p>{full?submit?"Ready to encrypt your coordinates in this browser.":"All seven cells placed. This exercise stays on your device.":`Choose the first of ${LENGTHS[ships.length]} cells. The ship extends ${vertical?"down":"right"}.`}</p>
      <div className="actions">
        <Button variant="outline" disabled={busy||full} onClick={()=>{setVertical(!vertical);setError("")}}><RotateCw data-icon="inline-start"/>{vertical?"Vertical":"Horizontal"}</Button>
        <Button variant="ghost" disabled={busy||!ships.length} onClick={()=>{setShips(ships.slice(0,-1));setError("")}}><Undo2 data-icon="inline-start"/>Undo</Button>
        <Button variant="ghost" disabled={busy} onClick={()=>{setShips([]);setError("")}}>Reset</Button>
      </div>
      {error&&<p role="alert">{error}</p>}
      {submit&&<Button disabled={!full||busy} onClick={()=>{if(complete(ships))submit(ships)}}><LockKeyhole data-icon="inline-start"/>Encrypt and submit</Button>}
    </div>
  </div>
}
