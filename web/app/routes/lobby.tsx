import {chain,ghostFleetAbi} from "@ghostfleet/chain"
import {ArrowRight} from "lucide-react"
import {useState} from "react"
import {Link,useNavigate} from "react-router"
import {zeroAddress} from "viem"
import {useConnection,useReadContract,useReadContracts} from "wagmi"
import {DeploymentNotice} from "~/components/layout/transaction"
import {Button} from "~/components/ui/button"
import {Field,FieldDescription,FieldGroup,FieldLabel} from "~/components/ui/field"
import {Input} from "~/components/ui/input"
import {parseId,Phase} from "~/features/game/model/game"
import {Create} from "~/features/lobby/create"
import {env} from "~/lib/env"
import {contract,short} from "~/lib/web3/config"

export default function Lobby(){
  const navigate=useNavigate()
  const {address,chainId}=useConnection()
  const [input,setInput]=useState("")
  const id=parseId(input)
  return <main className="page">
    <p className="eyebrow">Matchmaking</p>
    <h1>Match lobby</h1>
    <DeploymentNotice/>
    <div className="panels">
      <section className="panel"><h2>Host a duel</h2><Create key={`${address}-${chainId}`}/></section>
      <section className="panel"><h2>Join a duel</h2>
        <form onSubmit={e=>{e.preventDefault();if(id)navigate(`/game/${id}`)}}>
          <FieldGroup>
            <Field data-invalid={!!input&&!id}><FieldLabel htmlFor="id">Match ID</FieldLabel><Input id="id" inputMode="numeric" placeholder="Enter match number" value={input} onChange={e=>setInput(e.target.value)} aria-invalid={!!input&&!id}/><FieldDescription>Open the match to check the host before joining.</FieldDescription></Field>
            <Button variant="outline" type="submit" disabled={!id||!env.address}>Open match <ArrowRight data-icon="inline-end"/></Button>
          </FieldGroup>
        </form>
      </section>
    </div>
    {env.address&&<OpenRooms/>}
  </main>
}
function OpenRooms(){
  const count=useReadContract({chainId:chain.id,address:env.address,abi:ghostFleetAbi,functionName:"gameCount",query:{refetchInterval:12000}})
  const ids=Array.from({length:Math.min(10,Number(count.data??0n))},(_,i)=>(count.data??0n)-BigInt(i))
  const games=useReadContracts({contracts:ids.map(id=>({...contract(),functionName:"getGame" as const,args:[id] as const})),query:{enabled:ids.length>0,refetchInterval:12000}})
  const open=games.data?.flatMap(({result:g},i)=>g&&g.phase===Phase.Waiting&&g.invited===zeroAddress&&Number(g.deadline)*1000>Date.now()?[<Link className="room" key={ids[i]} to={`/game/${ids[i]}`}>Match #{ids[i]} · {short(g.creator.wallet)} <ArrowRight/></Link>]:[])
  return <section><h2>Recent open matches</h2>{count.isError||games.isError?<p>Unable to load rooms.</p>:open?.length?open:<p>No open seats in the last ten matches.</p>}</section>
}
