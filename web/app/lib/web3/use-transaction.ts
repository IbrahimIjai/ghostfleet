import {
  chain,
  type DuelWrite,
  type Game,
  type ghostFleetAbi,
  matchWalletAbi,
  matchWalletBytecode,
} from "@ghostfleet/chain"
import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import {
  type Address,
  type ContractFunctionArgs,
  encodeDeployData,
  encodeFunctionData,
  type Hash,
  type Hex,
  isAddressEqual,
  zeroAddress,
} from "viem"
import { useConnection } from "wagmi"
import {
  estimateGas,
  getConnection,
  sendTransaction,
  waitForTransactionReceipt,
  writeContract,
} from "wagmi/actions"
import { contract, walletConfig } from "./config"
import { readInvitation } from "./invitation"
import {
  budget,
  forgetSession,
  isActive,
  type MatchAccount,
  rememberAccount,
  startSession,
  submitOperation,
} from "./smart-account"

type Call = {
  [K in DuelWrite]: {
    functionName: K
    args: ContractFunctionArgs<typeof ghostFleetAbi, "nonpayable", K>
  }
}[DuelWrite]
function walletData(call: Call) {
  const abi = matchWalletAbi
  switch (call.functionName) {
    case "submitFleet":
      return encodeFunctionData({ abi, functionName: "submitFleet", args: [call.args[1], call.args[2]] })
    case "finalizeFleet":
      return encodeFunctionData({
        abi,
        functionName: "finalizeFleet",
        args: [call.args[1], call.args[2], call.args[3], call.args[4]],
      })
    case "fire":
      return encodeFunctionData({ abi, functionName: "fire", args: [call.args[1]] })
    case "resolveShot":
      return encodeFunctionData({
        abi,
        functionName: "resolveShot",
        args: [call.args[1], call.args[2], call.args[3]],
      })
    case "claimTimeout":
    case "resign":
      return encodeFunctionData({ abi, functionName: call.functionName })
    default:
      throw new Error("Invalid match action")
  }
}

export function useTransaction(wallet?: MatchAccount) {
  const { address } = useConnection()
  const cache = useQueryClient()
  const [stage, setStage] = useState("")
  const [error, setError] = useState("")
  const [hash, setHash] = useState<Hash>()
  const active = useRef(true)
  const running = useRef(false)
  const operation = useRef(false)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])

  function connected() {
    const current = getConnection(walletConfig)
    return active.current && !!address && current.address === address && current.chainId === chain.id
  }
  async function confirm(hash: Hash) {
    setHash(hash)
    setStage("Waiting for Sepolia confirmation")
    const receipt = await waitForTransactionReceipt(walletConfig, {
      chainId: chain.id,
      hash,
      timeout: 180000,
    })
    if (receipt.status !== "success") throw new Error("Transaction reverted")
    return receipt
  }
  async function ownerSend(data: Hex, to?: Address, value = 0n, gas?: bigint) {
    if (!address || !connected()) throw new Error("Wallet changed")
    setStage("Confirm in your wallet")
    return confirm(
      await sendTransaction(walletConfig, { account: address, chainId: chain.id, to, data, value, gas }),
    )
  }
  async function enable(id = 0n, invited: Address = zeroAddress, room?: Game) {
    const key = startSession()
    const seat = room && room.invited !== zeroAddress ? room.invited : undefined
    if (seat && room) {
      const owner = await readInvitation(room)
      if (!owner || !address || !isAddressEqual(owner, address)) throw new Error("Invalid invitation")
    }
    const data = wallet
      ? encodeFunctionData({ abi: matchWalletAbi, functionName: "renew", args: [key.address] })
      : seat
        ? encodeFunctionData({
            abi: matchWalletAbi,
            functionName: "acceptInvitation",
            args: [id, key.address],
          })
        : encodeDeployData({
            abi: matchWalletAbi,
            bytecode: matchWalletBytecode,
            args: [contract().address, id, invited, key.address],
          })
    let gas: bigint | undefined
    if (seat && address) {
      setStage("Checking the reserved seat and gas estimate")
      const estimate = await estimateGas(walletConfig, {
        chainId: chain.id,
        account: address,
        to: seat,
        data,
        value: budget,
      })
      gas = (estimate * 120n + 99n) / 100n
    }
    const receipt = await ownerSend(data, wallet?.address ?? seat, budget, gas)
    const created = wallet?.address ?? seat ?? receipt.contractAddress
    if (!created) throw new Error("No account created")
    const current = getConnection(walletConfig)
    if (address) rememberAccount(address, created)
    if (current.address === address && current.chainId === chain.id) key.remember(created)
    await cache.invalidateQueries()
    return receipt
  }
  function revoke() {
    if (wallet)
      run(async () => {
        await ownerSend(
          encodeFunctionData({ abi: matchWalletAbi, functionName: "revoke" }),
          wallet.address,
        )
        forgetSession(wallet.address)
        await cache.invalidateQueries()
      })
  }

  async function walletSend(wallet: MatchAccount, data: Hex, quick: boolean) {
    if (!connected() || wallet.owner !== address) throw new Error("Wallet changed")
    if (!quick) return ownerSend(data, wallet.address)
    operation.current = true
    setStage("Sending smart wallet move")
    return confirm(await submitOperation(wallet, data, connected))
  }

  async function batch(
    drafts: readonly [bigint, bigint],
    valid: readonly [boolean, boolean],
    proofs: readonly [Hex, Hex],
  ) {
    if (!wallet) throw new Error("Missing match wallet")
    const data = encodeFunctionData({
      abi: matchWalletAbi,
      functionName: "finalizeBoth",
      args: [drafts, valid, proofs],
    })
    await walletSend(wallet, data, isActive(wallet))
    await cache.invalidateQueries()
  }

  async function send(call: Call, automatic = false) {
    if (!connected() || !address) throw new Error("Wallet changed")
    const quick = wallet && isActive(wallet) && call.functionName !== "resign"
    if (automatic && !quick) throw new Error("Session ended")
    let receipt: Awaited<ReturnType<typeof confirm>>
    if (wallet) {
      if (call.args[0] !== wallet.id || wallet.owner !== address) throw new Error("Match changed")
      receipt = await walletSend(wallet, walletData(call), !!quick)
    } else {
      setStage("Confirm in your wallet")
      receipt = await confirm(
        await writeContract<
          typeof walletConfig,
          typeof ghostFleetAbi,
          DuelWrite,
          Call["args"],
          typeof chain.id
        >(walletConfig, { ...contract(), ...call, account: address }),
      )
    }
    await cache.invalidateQueries()
    return receipt
  }
  async function run(task: () => Promise<void>, initial = "Preparing transaction") {
    if (running.current) return
    running.current = true
    operation.current = false
    setError("")
    setHash(undefined)
    setStage(initial)
    try {
      await task()
    } catch (e) {
      const reason = e instanceof Error ? e.message : ""
      if (operation.current)
        setError(
          "Smart wallet move failed or timed out. Check the match, retry or stop the session to play manually.",
        )
      else if (/rejected|denied|cancelled/i.test(reason))
        setError("Request declined. You can try again.")
      else if (initial.startsWith("Retrieving")) setError("Proof unavailable. Retry if still pending.")
      else if (initial.startsWith("Decrypting"))
        setError("Unable to recover your fleet. Check your account and retry.")
      else if (initial.startsWith("Encrypting"))
        setError("Submission failed. Check your wallet, balance and relayer connection.")
      else
        setError("Transaction failed or timed out. Check the explorer and match status before retrying.")
    } finally {
      running.current = false
      setStage("")
    }
  }
  return { send, batch, run, enable, revoke, stage, hash, error, busy: Boolean(stage), active }
}
