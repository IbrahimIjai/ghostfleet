import { createPublicClient, getAddress, http, isAddress, isHash, zeroAddress } from "viem"
import { sepolia } from "viem/chains"

const broadcast = Bun.file(`contracts/broadcast/DeployGhostFleet.s.sol/${sepolia.id}/run-latest.json`)
if (!(await broadcast.exists())) {
  console.info("No Sepolia broadcast found. Keeping existing deployment metadata.")
  process.exit(0)
}
const { chain, transactions } = await broadcast.json()
const tx = transactions?.find(
  (t: { contractName: string; transactionType: string }) =>
    t.contractName === "GhostFleet" && t.transactionType === "CREATE",
)
if (
  Number(chain) !== sepolia.id ||
  !tx ||
  !isAddress(tx.contractAddress) ||
  tx.contractAddress === zeroAddress ||
  !isHash(tx.hash)
)
  throw new Error("Invalid Sepolia deployment")
const address = getAddress(tx.contractAddress)
const client = createPublicClient({ chain: sepolia, transport: http(process.env.RPC_URL) })
if ((await client.getChainId()) !== sepolia.id) throw new Error("RPC must point to Sepolia")
const receipt = await client.getTransactionReceipt({ hash: tx.hash })
if (receipt.status !== "success" || receipt.contractAddress?.toLowerCase() !== address.toLowerCase())
  throw new Error("Receipt mismatch")
const artifact = await Bun.file("contracts/out/GhostFleet.sol/GhostFleet.json").json()
if ((await client.getCode({ address })) !== artifact.deployedBytecode.object)
  throw new Error("Runtime code mismatch")
await Bun.write(
  "packages/chain/src/generated/deployment.ts",
  `export const sepoliaDeployment = { address: "${address}", transaction: "${tx.hash}", block: ${receipt.blockNumber}n } as const
`,
)
