import { mkdir } from "node:fs/promises"
import { keccak256 } from "viem"

const folder = "packages/chain/src/generated"
await mkdir(folder, { recursive: true })
for (const name of ["GhostFleet", "MatchWallet", "PlayerWallet"]) {
  const { abi, bytecode, deployedBytecode } = await Bun.file(
    `contracts/out/${name}.sol/${name}.json`,
  ).json()
  if (
    !Array.isArray(abi) ||
    !abi.length ||
    !bytecode?.object?.startsWith("0x") ||
    !deployedBytecode?.object
  )
    throw new Error(`Build ${name} first`)
  const key = name[0].toLowerCase() + name.slice(1)
  let source = `export const ${key}Abi = ${JSON.stringify(abi, null, 2)} as const\n`
  if (name === "MatchWallet") {
    source += `export const matchWalletBytecode = "${bytecode.object}" as const\nexport const matchWalletHash = "${keccak256(deployedBytecode.object)}" as const\n`
  }
  if (name === "PlayerWallet")
    source += `export const playerWalletHash = "${keccak256(deployedBytecode.object)}" as const\n`
  await Bun.write(`${folder}/${key}.ts`, source)
}
