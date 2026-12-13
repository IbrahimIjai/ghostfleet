import {
  chain,
  type DuelWrite,
  type Game,
  type ghostFleetAbi,
  matchWalletAbi,
  playerWalletAbi,
} from "@ghostfleet/chain"
import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import {
  type Address,
  type ContractFunctionArgs,
  encodeFunctionData,
  formatEther,
  type Hash,
  type Hex,
  isAddressEqual,
  zeroAddress,
} from "viem"
import { useConnection } from "wagmi"
import {
  estimateGas,
  getConnection,
  getGasPrice,
  sendTransaction,
  waitForTransactionReceipt,
  writeContract,
} from "wagmi/actions"
import { env } from "../env"
import { contract, walletConfig } from "./config"
import { readInvitation } from "./invitation"
import { loadPlayer, playerAddress } from "./player"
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
  const [quote, setQuote] = useState<{
    fee: string
    shared: boolean
    resolve: (accept: boolean) => void
  }>()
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
    if (!address) throw new Error("Wallet changed")
    const predicted = playerAddress(address)
    const seat =
      room && room.invited !== zeroAddress && room.invited !== predicted ? room.invited : undefined
    if (!wallet && !seat && !env.factory) {
      setStage("Confirm in your wallet")
      const receipt = await confirm(
        await writeContract(walletConfig, {
          ...contract(),
          account: address,
          ...(id === 0n
            ? { functionName: "createGame" as const, args: [invited] as const }
            : { functionName: "joinGame" as const, args: [id] as const }),
        }),
      )
      await cache.invalidateQueries()
      return receipt
    }
    const key = startSession()
    let created: Address
    let to: Address
    let data: Hex
    if (wallet) {
      created = to = wallet.address
      data = encodeFunctionData({ abi: matchWalletAbi, functionName: "renew", args: [key.address] })
    } else if (seat && room) {
      const owner = await readInvitation(room)
      if (!owner || !isAddressEqual(owner, address)) throw new Error("Invalid invitation")
      created = to = seat
      data = encodeFunctionData({
        abi: matchWalletAbi,
        functionName: "acceptInvitation",
        args: [id, key.address],
      })
    } else {
      if (!env.factory || !predicted) throw new Error("No player factory")
      const existing = await loadPlayer(address, id)
      if (existing) {
        const move = encodeFunctionData({
          abi: playerWalletAbi,
          functionName: "play",
          args: [id, invited],
        })
        const receipt = await walletSend(existing, move, isActive(existing))
        rememberAccount(address, existing.address)
        await cache.invalidateQueries()
        return receipt
      }
      created = predicted
      to = env.factory
      data = encodeFunctionData({
        abi: playerWalletAbi,
        functionName: "start",
        args: [contract().address, key.address, id, invited],
      })
    }
    setStage("Estimating setup fees")
    const [estimate, price] = await Promise.all([
      estimateGas(walletConfig, { chainId: chain.id, account: address, to, data, value: budget }),
      getGasPrice(walletConfig, { chainId: chain.id }),
    ])
    const gas = (estimate * 120n + 99n) / 100n
    const fee = formatEther(estimate * price)
    if (!connected()) throw new Error("Wallet changed")
    const accepted = await new Promise<boolean>((resolve) =>
      setQuote({ fee, shared: !seat && (!wallet || !!wallet.persistent), resolve }),
    )
    setQuote(undefined)
    if (!accepted) throw new Error("Cancelled")
    const receipt = await ownerSend(data, to, budget, gas)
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
    const data = wallet.persistent
      ? encodeFunctionData({
          abi: playerWalletAbi,
          functionName: "finalizeBoth",
          args: [wallet.id, drafts, valid, proofs],
        })
      : encodeFunctionData({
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
      const data = wallet.persistent
        ? encodeFunctionData({ abi: contract().abi, functionName: call.functionName, args: call.args })
        : walletData(call)
      receipt = await walletSend(wallet, data, !!quick)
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
  return { quote, send, batch, run, enable, revoke, stage, hash, error, busy: Boolean(stage), active }
}
