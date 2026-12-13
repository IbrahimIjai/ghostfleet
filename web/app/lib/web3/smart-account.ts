import { chain, type Game, matchWalletAbi, matchWalletHash } from "@ghostfleet/chain"
import {
  type Address,
  getAddress,
  type Hex,
  http,
  isAddressEqual,
  keccak256,
  parseEther,
  zeroAddress,
  zeroHash,
} from "viem"
import {
  createBundlerClient,
  entryPoint08Abi,
  entryPoint08Address,
  getUserOperationHash,
  toSmartAccount,
} from "viem/account-abstraction"
import { generatePrivateKey, type PrivateKeyAccount, privateKeyToAccount } from "viem/accounts"
import { getPublicClient } from "wagmi/actions"
import { contract, walletConfig } from "./config"
import { invitationOwner } from "./invitation"
import { loadPlayer, playerAddress } from "./player"

const supportedWallets = new Set<Hex>([
  matchWalletHash,
  "0x3901fa924122a80fabaf3bb5b606a1d218202ae10821c728f8e7d162c43d9aed",
  "0x83b780ff4a092b72a7cd732d6cbdec96d6b3982f8f08a7f458839f975974b3e6",
])
const bundlerUrl = "https://public.pimlico.io/v2/11155111/rpc"
const entryPoint = { abi: entryPoint08Abi, address: entryPoint08Address, version: "0.8" } as const
export const budget = parseEther("0.00001")
export type MatchAccount = {
  address: Address
  owner: Address
  id: bigint
  signer: Address
  persistent?: boolean
  expires: number
}
const signers = new Map<Address, PrivateKeyAccount>()
function walletTag(owner: Address, account: Address) {
  return `ghostfleet:${chain.id}:${contract().address}:${owner}:${getAddress(account)}`
}
export function rememberAccount(owner: Address, account: Address) {
  try {
    localStorage.setItem(walletTag(owner, account), "1")
  } catch {
    return
  }
}
export function knownAccount(owner: Address, account: Address) {
  try {
    return localStorage.getItem(walletTag(owner, account)) === "1"
  } catch {
    return false
  }
}
export function clearSessions() {
  signers.clear()
}
export function forgetSession(wallet: Address) {
  signers.delete(getAddress(wallet))
}
export function startSession() {
  const key = privateKeyToAccount(generatePrivateKey())
  return {
    address: key.address,
    remember: (wallet: Address) => {
      signers.set(getAddress(wallet), key)
    },
  }
}
export function isActive(wallet?: MatchAccount) {
  return (
    !!wallet &&
    wallet.expires * 1000 > Date.now() &&
    signers.get(getAddress(wallet.address))?.address === wallet.signer
  )
}

export async function findAccount(owner: Address, id: bigint, game: Game) {
  const client = getPublicClient(walletConfig, { chainId: chain.id })
  const predicted = playerAddress(owner)
  if (
    predicted &&
    [game.creator.wallet, game.challenger.wallet].some((a) => isAddressEqual(a, predicted))
  )
    return loadPlayer(owner, id)
  let hostHash: Hex = zeroHash
  for (const address of [game.creator.wallet, game.challenger.wallet]) {
    if (address === zeroAddress) continue
    const code = await client.getCode({ address })
    if (!code || typeof code !== "string") continue
    const hash = keccak256(code)
    if (address === game.creator.wallet) hostHash = hash
    const guest =
      address === game.invited &&
      invitationOwner(game.creator.wallet, contract().address, hostHash, code)
    if (!supportedWallets.has(hash) && (!guest || !isAddressEqual(guest, owner))) continue
    const [player, engine, match, signer, expires] = await client.readContract({
      abi: matchWalletAbi,
      address,
      functionName: "details",
    })
    if (isAddressEqual(player, owner) && isAddressEqual(engine, contract().address) && id === match)
      return { address, owner, id, signer, expires }
  }
  return null
}

export async function submitOperation(wallet: MatchAccount, data: Hex, connected: () => boolean) {
  const key = signers.get(getAddress(wallet.address))
  if (!key || !isActive(wallet) || !connected()) throw new Error("Inactive session")
  const client = getPublicClient(walletConfig, { chainId: chain.id })
  const account = await toSmartAccount({
    client,
    entryPoint,
    async getAddress() {
      return wallet.address
    },
    async getFactoryArgs() {
      return { factory: undefined, factoryData: undefined }
    },
    async encodeCalls() {
      throw new Error("Only game methods are allowed")
    },
    async signMessage() {
      throw new Error("Message signing disabled")
    },
    async signTypedData() {
      throw new Error("Typed data signing disabled")
    },
    async getStubSignature() {
      return key.sign({ hash: zeroHash })
    },
    async signUserOperation({ chainId = chain.id, ...op }) {
      if (chainId !== chain.id || op.callData !== data || !isActive(wallet) || !connected())
        throw new Error("Session changed")
      const gas = op.callGasLimit + op.verificationGasLimit + op.preVerificationGas
      if (gas * op.maxFeePerGas > budget) throw new Error("Over session budget")
      return key.sign({
        hash: getUserOperationHash({
          chainId,
          entryPointAddress: entryPoint.address,
          entryPointVersion: entryPoint.version,
          userOperation: { ...op, sender: wallet.address },
        }),
      })
    },
  })
  const bundler = createBundlerClient({
    client,
    account,
    chain,
    transport: http(bundlerUrl, { retryCount: 0, timeout: 30000 }),
  })
  const response = await fetch(bundlerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "pimlico_getUserOperationGasPrice",
      params: [],
    }),
    signal: AbortSignal.timeout(12000),
  })
  const { result } = await response.json()
  const maxFeePerGas = BigInt(result.standard.maxFeePerGas)
  const maxPriorityFeePerGas = BigInt(result.standard.maxPriorityFeePerGas)
  const hash = await bundler.sendUserOperation({ callData: data, maxFeePerGas, maxPriorityFeePerGas })
  const resultReceipt = await bundler.waitForUserOperationReceipt({ hash, timeout: 150000 })
  if (!resultReceipt.success || !isAddressEqual(resultReceipt.sender, wallet.address))
    throw new Error("Game operation reverted")
  return resultReceipt.receipt.transactionHash
}
