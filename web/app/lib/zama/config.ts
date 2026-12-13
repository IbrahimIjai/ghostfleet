import { createConfig } from "@zama-fhe/react-sdk/wagmi"
import { MemoryStorage } from "@zama-fhe/sdk"
import { sepolia } from "@zama-fhe/sdk/chains"
import { web } from "@zama-fhe/sdk/web"
import { env } from "../env"
import { walletConfig } from "../web3/config"

export const zamaConfig = createConfig({
  wagmiConfig: walletConfig,
  chains: [{ ...sepolia, network: env.rpc ?? sepolia.network }],
  relayers: { [sepolia.id]: web() },
  storage: new MemoryStorage(),
  permitStorage: new MemoryStorage(),
  clearCredentialsOnWalletChange: true,
  telemetry: "off",
})
