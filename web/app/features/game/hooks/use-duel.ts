import type { Game, Player } from "@ghostfleet/chain"
import { encode } from "@ghostfleet/game"
import { useZamaSDK } from "@zama-fhe/react-sdk"
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react"
import type { Address, Hex } from "viem"
import { readContract } from "wagmi/actions"
import { contract, walletConfig } from "~/lib/web3/config"
import { isActive, type MatchAccount } from "~/lib/web3/smart-account"
import { useTransaction } from "~/lib/web3/use-transaction"
import { encryptedShips, fleetInputs, publicProof } from "~/lib/zama/fleet"
import { recoverVessels, type Squadron } from "../model/fleet"
import { Phase, perspective, samePendingShot } from "../model/game"

export function useDuel(
  id: bigint,
  game: Game,
  address?: Address,
  wallet?: MatchAccount,
  offline = false,
) {
  const sdk = useZamaSDK()
  const tx = useTransaction(wallet)
  const [layout, setLayout] = useState<Squadron>()
  const { self } = perspective(game, address)
  const [revealed, setRevealed] = useState<{ handle: Hex; mask: bigint }>()
  const contractAddress = contract().address

  async function latest() {
    return readContract(walletConfig, { ...contract(), functionName: "getGame", args: [id] })
  }

  function submit(ships: Squadron) {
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
      if (tx.active.current) setLayout(ships)
    }, "Encrypting fleet in your browser")
  }

  function finalize(player: Player, automatic = false) {
    tx.run(async () => {
      const { value, proof } = await publicProof(sdk, player.validity)
      const current = await latest()
      const draft = perspective(current, player.wallet).self
      if (
        current.phase !== Phase.Placement ||
        Date.now() >= Number(current.deadline) * 1000 ||
        draft?.draftId !== player.draftId ||
        draft.validity !== player.validity
      )
        return
      await tx.send(
        {
          functionName: "finalizeFleet",
          args: [id, player.wallet, player.draftId, value, proof],
        },
        automatic,
      )
    }, "Retrieving fleet validation proof")
  }

  function finalizeBoth() {
    tx.run(async () => {
      const { creator, challenger } = game
      const [a, b] = await Promise.all([
        publicProof(sdk, creator.validity),
        publicProof(sdk, challenger.validity),
      ])
      const current = await latest()
      if (
        current.phase !== Phase.Placement ||
        Date.now() >= Number(current.deadline) * 1000 ||
        current.creator.validity !== creator.validity ||
        current.challenger.validity !== challenger.validity ||
        current.creator.draftId !== creator.draftId ||
        current.challenger.draftId !== challenger.draftId
      )
        return
      await tx.batch([creator.draftId, challenger.draftId], [a.value, b.value], [a.proof, b.proof])
    }, "Retrieving both fleet proofs")
  }

  function resolve(automatic = false) {
    tx.run(async () => {
      if (automatic && !samePendingShot(game, await latest())) return
      const { value, proof } = await publicProof(sdk, game.result)
      if (!samePendingShot(game, await latest())) return
      await tx.send({ functionName: "resolveShot", args: [id, game.shotId, value, proof] }, automatic)
    }, "Retrieving shot proof")
  }

  function recover() {
    if (!self?.ready) return
    const handle = self.board
    tx.run(async () => {
      const inputs = [{ encryptedValue: handle, contractAddress }]
      const values = wallet
        ? await sdk.decryption.delegatedDecryptValues(inputs, wallet.address)
        : await sdk.decryption.decryptValues(inputs, { timeout: 90000 })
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
  const vessels = useMemo(
    () => (mask === undefined ? [] : layout && encode(layout) === mask ? layout : recoverVessels(mask)),
    [mask, layout],
  )
  const request = game.phase === Phase.Pending ? game.shotId : self?.draftId
  const attempted = useRef<bigint>(0n)
  const auto = useEffectEvent(() => {
    if (
      !request ||
      !self ||
      tx.busy ||
      offline ||
      !isActive(wallet) ||
      Date.now() >= Number(game.deadline) * 1000
    )
      return
    attempted.current = request
    if (game.phase === Phase.Pending) resolve(true)
    else finalize(self, true)
  })
  const delay = game.phase === Phase.Pending && game.turn !== address ? 35000 : 800
  const enabled = isActive(wallet) && !offline && !tx.busy
  useEffect(() => {
    if (!enabled || !request || attempted.current === request) return
    const timer = setTimeout(() => auto(), delay)
    return () => clearTimeout(timer)
  }, [request, enabled, delay])
  return {
    quick: isActive(wallet),
    vessels,
    finalizeBoth: wallet && game.creator.draftId && game.challenger.draftId ? finalizeBoth : undefined,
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
