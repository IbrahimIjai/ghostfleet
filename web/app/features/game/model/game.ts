import {maxUint256} from "viem"

export const Phase={Waiting:0,Placement:1,Active:2,Pending:3,Finished:4,Cancelled:5} as const

export function parseId(text?:string) {
  const id=text?.trim()
  if(!id || !/^[1-9]\d{0,77}$/.test(id))return
  const value=BigInt(id)
  if(value<=maxUint256)return value
}
