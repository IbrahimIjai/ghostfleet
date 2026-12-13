import { encode, type Fleet } from "@ghostfleet/game"
import type { EncryptInput, EncryptResult, ZamaSDK } from "@zama-fhe/sdk"
import { decodeAbiParameters, type Hex } from "viem"

export function fleetInputs(ships: Fleet): EncryptInput[] {
  encode(ships)
  return ships.flatMap<EncryptInput>((ship) => [
    { type: "euint8", value: BigInt(ship.x) },
    { type: "euint8", value: BigInt(ship.y) },
    { type: "ebool", value: ship.vertical },
  ])
}
export function encryptedShips({ encryptedValues: values }: EncryptResult) {
  if (values.length !== 9) throw new Error("Unexpected handle count")
  function ship(offset: number) {
    return { x: values[offset], y: values[offset + 1], vertical: values[offset + 2] }
  }
  return [ship(0), ship(3), ship(6)] as const
}

export async function publicProof(sdk: ZamaSDK, handle: Hex) {
  for (let attempt = 0; ; attempt++) {
    try {
      const result = await sdk.decryption.decryptPublicValues([handle], { timeout: 30000 })
      const [value] = decodeAbiParameters([{ type: "bool" }], result.abiEncodedClearValues)
      return { value, proof: result.decryptionProof }
    } catch (error) {
      if (attempt >= 2) throw error
      await new Promise((resolve) => setTimeout(resolve, 3000 * (attempt + 1)))
    }
  }
}
