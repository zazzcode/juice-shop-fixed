/*
 * Copyright (c) 2014-2026 Bjoern Kimminich & the OWASP Juice Shop contributors.
 * SPDX-License-Identifier: MIT
 */

import { createPrivateKey, createPublicKey, generateKeyPairSync, type KeyObject } from 'node:crypto'
import { readFileSync } from 'node:fs'

export function validateSessionKey (key: Pick<KeyObject, 'asymmetricKeyType' | 'asymmetricKeyDetails'>) {
  if (key.asymmetricKeyType !== 'rsa' || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) {
    throw new Error('Session signing key must be an RSA private key of at least 2048 bits')
  }
}

export function loadSessionKeys (filePath = process.env.JUICE_SHOP_SESSION_KEY_FILE, environment = process.env.NODE_ENV) {
  let privateKey: KeyObject
  if (filePath === undefined) {
    if (environment === 'production') {
      throw new Error('JUICE_SHOP_SESSION_KEY_FILE is required in production')
    }
    privateKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey
  } else {
    try {
      privateKey = createPrivateKey(readFileSync(filePath))
    } catch {
      throw new Error('Cannot load the configured session signing key')
    }
    validateSessionKey(privateKey)
  }
  return { privateKey, publicKey: createPublicKey(privateKey) }
}
