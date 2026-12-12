/*
 * Copyright (c) 2014-2026 Bjoern Kimminich & the OWASP Juice Shop contributors.
 * SPDX-License-Identifier: MIT
 */

import { BrowserProvider, type Eip1193Provider } from 'ethers'

interface InjectedWallet extends Eip1193Provider {
  on?: (name: 'chainChanged', listener: () => void) => void
  removeListener?: (name: 'chainChanged', listener: () => void) => void
}

export function getInjectedWallet (browser: Window = window): InjectedWallet | undefined {
  return (browser as Window & { ethereum?: InjectedWallet }).ethereum
}

export function createWalletProvider (wallet = getInjectedWallet()): BrowserProvider {
  if (wallet === undefined) throw new Error('A browser wallet is required')
  return new BrowserProvider(wallet)
}

export async function connectWallet (wallet: InjectedWallet) {
  const provider = createWalletProvider(wallet)
  try {
    const signer = await provider.getSigner()
    const network = await provider.getNetwork()
    return { account: await signer.getAddress(), chainId: network.chainId }
  } finally {
    provider.destroy()
  }
}
