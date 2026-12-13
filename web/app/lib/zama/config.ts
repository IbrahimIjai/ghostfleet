import {createConfig} from "@zama-fhe/react-sdk/wagmi"
import {MemoryStorage} from "@zama-fhe/sdk"
import {sepolia} from "@zama-fhe/sdk/chains"
import {web} from "@zama-fhe/sdk/web"
import {walletConfig} from "../web3/config"
import {env} from "../env"

export const zamaConfig=createConfig({
  wagmiConfig:walletConfig,
  chains:[{...sepolia,network:env.rpc??sepolia.network}],
  relayers:{[sepolia.id]:web()},
  storage:new MemoryStorage(),
  permitStorage:new MemoryStorage(),
  clearCredentialsOnWalletChange:true,
  telemetry:"off"
})
