/*
 * Copyright (c) 2014-2026 Bjoern Kimminich & the OWASP Juice Shop contributors.
 * SPDX-License-Identifier: MIT
 */

import { connectWallet, getInjectedWallet } from './injected-wallet'

describe('injected wallet', () => {
  const address = '0x00000000000000000000000000000000000000aA'

  it('reports an uninstalled wallet', () => {
    expect(getInjectedWallet({} as Window)).toBeUndefined()
  })

  it('requests an account and reports the selected test network', async () => {
    let approved = false
    const methods: string[] = []
    const wallet = {
      request: async ({ method }: { method: string }) => {
        methods.push(method)
        if (method === 'eth_chainId') return '0xaa36a7'
        if (method === 'eth_accounts') return approved ? [address.toLowerCase()] : []
        if (method === 'eth_requestAccounts') {
          approved = true
          return [address.toLowerCase()]
        }
        throw new Error(`Unexpected wallet method ${method}`)
      }
    }

    const connection = await connectWallet(wallet)
    expect(connection.account.toLowerCase()).toEqual(address.toLowerCase())
    expect(connection.chainId).toEqual(11155111n)
    expect(methods).toContain('eth_requestAccounts')
  })

  it('propagates the injected wallet rejection without reporting a connection', async () => {
    const wallet = {
      request: async ({ method }: { method: string }) => {
        if (method === 'eth_chainId') return '0xaa36a7'
        if (method === 'eth_accounts') return []
        throw Object.assign(new Error('Account access rejected'), { code: 4001 })
      }
    }

    await expect(connectWallet(wallet)).rejects.toThrow(/user rejected|Account access rejected/i)
  })
})
