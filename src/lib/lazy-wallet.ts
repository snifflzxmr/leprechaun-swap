import { Chain } from '@tcswap/core'

// A connect descriptor the SDK registers at startup. The real package is imported
// on the first connect, so the homepage does not download it.

type ConnectFn = (...args: any[]) => Promise<boolean>

type Connector = {
  connectWallet: (connectParams: any) => ConnectFn
  supportedChains: Chain[]
}

export function lazyNamedWallet<Name extends string>(name: Name, supportedChains: readonly Chain[], load: () => Promise<Connector>) {
  let options: any

  const connect: ConnectFn = async (...args) => {
    if (!options) return false
    const real = await load()
    return real.connectWallet(options)(...args)
  }

  return {
    [name]: {
      connectWallet: (given: any) => {
        options = given
        return connect
      },
      supportedChains: [...supportedChains]
    }
  } as { [K in Name]: Connector }
}
