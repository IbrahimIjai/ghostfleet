import {chain,type DuelWrite, type ghostFleetAbi} from "@ghostfleet/chain"
import {useQueryClient} from "@tanstack/react-query"
import {useEffect,useRef,useState} from "react"
import type {ContractFunctionArgs,Hash} from "viem"
import {useConnection} from "wagmi"
import {getConnection,waitForTransactionReceipt,writeContract} from "wagmi/actions"
import {contract,walletConfig} from "./config"

type Call = {[K in DuelWrite]: {functionName:K;args:ContractFunctionArgs<typeof ghostFleetAbi,"nonpayable",K>}}[DuelWrite]

export function useTransaction(){
  const {address}=useConnection()
  const cache=useQueryClient()
  const [stage,setStage]=useState("")
  const [error,setError]=useState("")
  const [hash,setHash]=useState<Hash>()
  const active=useRef(true)
  const running=useRef(false)
  useEffect(()=>{
    active.current=true
    return ()=>{active.current=false}
  },[])

  async function send(call:Call){
    const current=getConnection(walletConfig)
    if(!active.current || !address || current.address!==address || current.chainId!==chain.id)throw new Error("Wallet changed")
    setStage("Confirm in your wallet")
    const tx = await writeContract<
      typeof walletConfig,
      typeof ghostFleetAbi,
      DuelWrite,
      Call["args"],
      typeof chain.id
    >(walletConfig, { ...contract(), ...call, account: address })
    setHash(tx)
    setStage("Waiting for Sepolia confirmation")
    const receipt=await waitForTransactionReceipt(walletConfig,{chainId:chain.id,hash:tx,timeout:180000})
    if(receipt.status!=="success")throw new Error("Transaction reverted")
    await cache.invalidateQueries()
    return receipt
  }
  async function run(task:()=>Promise<void>,initial="Preparing transaction"){
    if(running.current)return
    running.current=true
    setError("")
    setHash(undefined)
    setStage(initial)
    try {
      await task()
    } catch(e) {
      const reason=e instanceof Error? e.message:""
      setError(/rejected|denied|cancelled/i.test(reason)?"Request declined. You can try again.":initial.startsWith("Retrieving")?"Proof or settlement unavailable. Refresh the match and retry if still pending.":initial.startsWith("Decrypting")?"Unable to recover your fleet. Check your account and retry.":initial.startsWith("Encrypting")?"Submission failed. Check your wallet, balance and relayer connection.":"Transaction failed or timed out. Check the explorer and match status before retrying.")
    }finally{
      running.current=false
      setStage("")
    }
  }
  return {send,run,stage,hash,error,busy:Boolean(stage),active}
}
