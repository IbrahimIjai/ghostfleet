import type { Game, Player } from "@ghostfleet/chain"
import type { Fleet } from "@ghostfleet/game"
import { useZamaSDK } from "@zama-fhe/react-sdk"
import { useState } from "react"
import type { Address, Hex } from "viem"
import { readContract } from "wagmi/actions"
import { contract, walletConfig } from "~/lib/web3/config"
import { useTransaction } from "~/lib/web3/use-transaction"
import { encryptedShips, fleetInputs, publicProof } from "~/lib/zama/fleet"
import { Phase, perspective } from "../model/game"

export function useDuel(id: bigint, game: Game, address?: Address) {
  const sdk = useZamaSDK()
  const tx = useTransaction()
  const { self } = perspective(game, address)
  const [revealed, setRevealed] = useState<{ handle: Hex; mask: bigint }>()
  const contractAddress = contract().address

  async function latest() {
    return readContract(walletConfig, { ...contract(), functionName: "getGame", args: [id] })
  }

  function submit(ships: Fleet) {
    if (!address || !self || self.ready || self.draftId) return
    tx.run(async () => {
      const encrypted = await sdk.encrypt(
        { contractAddress, userAddress: address, values: fleetInputs(ships) },
        { timeout: 120000 },
      )
      const current = await latest()
      const player = perspective(current, address).self
      if (current.phase !== Phase.Placement || !player || player.ready || player.draftId) return
      await tx.send({
        functionName: "submitFleet",
        args: [id, encryptedShips(encrypted), encrypted.inputProof],
      })
    }, "Encrypting fleet in your browser")
  }

  function finalize(player: Player) {
    tx.run(async () => {
      const { value, proof } = await publicProof(sdk, player.validity)
      const current = await latest()
      const draft = perspective(current, player.wallet).self
      if (
        current.phase !== Phase.Placement ||
        draft?.draftId !== player.draftId ||
        draft.validity !== player.validity
      )
        return
      await tx.send({
        functionName: "finalizeFleet",
        args: [id, player.wallet, player.draftId, value, proof],
      })
    }, "Retrieving fleet validation proof")
  }

  function resolve() {
    tx.run(async () => {
      const { value, proof } = await publicProof(sdk, game.result)
      const current = await latest()
      if (
        current.phase !== Phase.Pending ||
        current.shotId !== game.shotId ||
        current.result !== game.result
      )
        return
      await tx.send({ functionName: "resolveShot", args: [id, game.shotId, value, proof] })
    }, "Retrieving shot proof")
  }

  function recover() {
    if (!self?.ready) return
    const handle = self.board
    tx.run(async () => {
      const values = await sdk.decryption.decryptValues([{ encryptedValue: handle, contractAddress }], {
        timeout: 90000,
      })
      const mask = values[handle]
      if (typeof mask !== "bigint") throw new Error("Unexpected board")
      if (tx.active.current) setRevealed({ handle, mask })
    }, "Decrypting your fleet · approve the wallet signature")
  }

  function action(functionName: "joinGame" | "resign" | "claimTimeout") {
    tx.run(async () => {
      await tx.send({ functionName, args: [id] })
    })
  }
  function fire(cell: number) {
    tx.run(async () => {
      await tx.send({ functionName: "fire", args: [id, cell] })
    })
  }
  const mask = self?.ready && revealed?.handle === self.board ? revealed.mask : undefined
  return {
    tx,
    action,
    fire,
    submit,
    resolve,
    finalize,
    recover,
    mask,
    hide: () => setRevealed(undefined),
  }
}
export type Duel = ReturnType<typeof useDuel>
