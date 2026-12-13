import { strict as assert } from "node:assert"
import { spawn } from "node:child_process"
import { readFile } from "node:fs/promises"
import { createInterface } from "node:readline"
import { type EncryptInput, MemoryStorage, ZamaSDK } from "@zama-fhe/sdk"
import { sepolia as fhe } from "@zama-fhe/sdk/chains"
import { node } from "@zama-fhe/sdk/node"
import { createConfig } from "@zama-fhe/sdk/viem"
import {
  createPublicClient,
  createTestClient,
  createWalletClient,
  type Hash,
  type Hex,
  http,
  keccak256,
  parseEther,
  zeroAddress,
  zeroHash,
} from "viem"
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts"
import { sepolia } from "viem/chains"
import type { ghostFleetAbi } from "../packages/chain/src/generated/ghostFleet"
import type { playerWalletAbi } from "../packages/chain/src/generated/playerWallet"

const fork = spawn(
  "anvil",
  [
    "--fork-url",
    fhe.network,
    "--host",
    "127.0.0.1",
    "--port",
    "0",
    "--accounts",
    "0",
    "--no-storage-caching",
  ],
  { stdio: ["ignore", "pipe", "ignore"] },
)

function stop() {
  fork.kill()
}
process.on("exit", stop)
process.on("SIGINT", () => process.exit(130))
process.on("SIGTERM", () => process.exit(143))

const url = new Promise<string>((resolve, reject) => {
  const lines = createInterface({ input: fork.stdout })
  lines.on("line", (line) => {
    const port = line.match(/Listening on 127\.0\.0\.1:(\d+)/)?.[1]
    if (port) resolve(`http://127.0.0.1:${port}`)
  })
  fork.once("error", reject)
  fork.once("exit", () => reject(new Error("Anvil failed to start")))
})

let stage = "starting the Sepolia fork"
const timeout = setTimeout(() => {
  console.error(`Timed out while ${stage}`)
  process.exit(1)
}, 180000)

async function run() {
  const local = { chain: sepolia, transport: http(await url, { timeout: 60000, retryCount: 0 }) }
  const client = createPublicClient(local)
  const test = createTestClient({ ...local, mode: "anvil" })
  assert.match(await client.request({ method: "web3_clientVersion" }), /anvil/i)
  assert.equal(await client.getChainId(), fhe.id)
  console.info("Local Sepolia fork at block", String(await client.getBlockNumber()))

  const { abi, bytecode }: { abi: typeof ghostFleetAbi; bytecode: { object: Hex } } = JSON.parse(
    await readFile("contracts/out/GhostFleet.sol/GhostFleet.json", "utf8"),
  )
  function wallet() {
    return createWalletClient({ ...local, account: privateKeyToAccount(generatePrivateKey()) })
  }
  const host = wallet()
  const guest = wallet()
  for (const { account } of [host, guest]) {
    await test.setBalance({ address: account.address, value: parseEther("2") })
  }
  async function confirm(hash: Hash) {
    const receipt = await client.waitForTransactionReceipt({ hash, timeout: 30000 })
    assert.equal(receipt.status, "success")
    return receipt
  }

  stage = "deploying GhostFleet locally"
  const { contractAddress: address } = await confirm(
    await host.deployContract({ abi, bytecode: bytecode.object }),
  )
  assert(address)
  const {
    abi: accountAbi,
    bytecode: walletCode,
    deployedBytecode,
  }: {
    abi: typeof playerWalletAbi
    bytecode: { object: Hex }
    deployedBytecode: { object: Hex }
  } = JSON.parse(await readFile("contracts/out/PlayerWallet.sol/PlayerWallet.json", "utf8"))
  stage = "deploying the player wallet implementation"
  const deployment = await confirm(
    await host.deployContract({ abi: accountAbi, bytecode: walletCode.object }),
  )
  const factory = deployment.contractAddress
  assert(factory)
  const runtime = await client.getCode({ address: factory })
  assert(runtime)
  assert.equal(keccak256(runtime), keccak256(deployedBytecode.object))
  stage = "creating a reserved match"
  const created = await confirm(
    await host.writeContract({
      abi: accountAbi,
      address: factory,
      functionName: "start",
      args: [address, wallet().account.address, 0n, guest.account.address],
      value: parseEther("0.00001"),
    }),
  )
  const joined = await confirm(
    await guest.writeContract({
      abi: accountAbi,
      address: factory,
      functionName: "start",
      args: [address, wallet().account.address, 1n, zeroAddress],
      value: parseEther("0.00001"),
    }),
  )
  const room = await client.readContract({ abi, address, functionName: "getGame", args: [1n] })
  const invited = room.invited
  assert.equal(room.challenger.wallet, invited)
  const [owner, engine] = await client.readContract({
    abi: accountAbi,
    address: invited,
    functionName: "details",
  })
  assert.equal(owner, guest.account.address)
  assert.equal(engine.toLowerCase(), address.toLowerCase())
  stage = "reusing the same two accounts"
  const reuse = await confirm(
    await host.writeContract({
      abi: accountAbi,
      address: room.creator.wallet,
      functionName: "play",
      args: [0n, zeroAddress],
    }),
  )
  const joinAgain = await confirm(
    await guest.writeContract({
      abi: accountAbi,
      address: invited,
      functionName: "play",
      args: [2n, zeroAddress],
    }),
  )
  const second = await client.readContract({ abi, address, functionName: "getGame", args: [2n] })
  assert.equal(second.creator.wallet, room.creator.wallet)
  assert.equal(second.challenger.wallet, invited)
  console.info(
    "Gas for implementation, first create/join, repeat create/join",
    ...[deployment, created, joined, reuse, joinAgain].map((r) => String(r.gasUsed)),
  )
  stage = "encrypting a synthetic fleet with the Sepolia relayer"
  const sdk = new ZamaSDK(
    createConfig({
      chains: [fhe],
      publicClient: createPublicClient({ chain: sepolia, transport: http(fhe.network) }),
      walletClient: guest,
      storage: new MemoryStorage(),
      relayers: { [fhe.id]: node() },
      telemetry: "off",
    }),
  )
  try {
    const values = [0, 1, 2].flatMap<EncryptInput>((i) => [
      { type: "euint8", value: BigInt(i) },
      { type: "euint8", value: 0n },
      { type: "ebool", value: true },
    ])
    const { encryptedValues: handles, inputProof } = await sdk.encrypt(
      {
        contractAddress: address,
        userAddress: invited,
        values,
      },
      { timeout: 90000 },
    )
    assert.equal(handles.length, 9)
    const ship = (offset: number) => ({
      x: handles[offset],
      y: handles[offset + 1],
      vertical: handles[offset + 2],
    })
    stage = "verifying encrypted inputs against the forked hosts"
    const receipt = await confirm(
      await guest.writeContract({
        abi: accountAbi,
        address: invited,
        functionName: "submitFleet",
        args: [1n, [ship(0), ship(3), ship(6)], inputProof],
      }),
    )
    const { challenger } = await client.readContract({
      abi,
      address,
      functionName: "getGame",
      args: [1n],
    })
    assert.notEqual(challenger.validity, zeroHash)
    assert.notEqual(challenger.board, zeroHash)
    assert(challenger.draftId > 0n && !challenger.ready)
    console.info(
      `Input proof accepted on fork. Placement used ${receipt.gasUsed} gas. Validation pending.`,
    )
  } finally {
    sdk.terminate()
  }
}

try {
  await run()
} catch (error) {
  console.error(
    `Fork test failed while ${stage} (${error instanceof Error ? error.name : "unknown error"})`,
  )
  process.exitCode = 1
} finally {
  clearTimeout(timeout)
  stop()
}
process.exit(process.exitCode ?? 0)
