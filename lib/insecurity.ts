/*
 * Copyright (c) 2014-2026 Bjoern Kimminich & the OWASP Juice Shop contributors.
 * SPDX-License-Identifier: MIT
 */

import crypto from 'node:crypto'
import { type Request, type Response, type NextFunction } from 'express'
import { type UserModel } from '@juice-shop/models/user'
import { expressjwt, UnauthorizedError } from 'express-jwt'
import jwt from 'jsonwebtoken'
import sanitizeHtmlLib from 'sanitize-html'
import sanitizeFilenameLib from 'sanitize-filename'
import * as utils from './utils'
import { loadSessionKeys } from './sessionKeys'

// @ts-expect-error FIXME no typescript definitions for z85 :(
import * as z85 from 'z85'

const { privateKey, publicKey } = loadSessionKeys()
const sessionAlgorithm = 'RS256' as const
let sessionGeneration = crypto.randomUUID()
const sessions = new Map<string, ResponseWithUser>()
const latestSession = new Map<number, string>()
const deluxeKey = crypto.hkdfSync('sha256', privateKey.export({ type: 'pkcs8', format: 'der' }), '', 'juice-shop-deluxe-membership', 32)

interface ResponseWithUser {
  status?: string
  data: UserModel
  iat?: number
  exp?: number
  bid?: number
}

interface IAuthenticatedUsers {
  put: (token: string, user: ResponseWithUser) => void
  get: (token?: string) => ResponseWithUser | undefined
  tokenOf: (user: UserModel) => string | undefined
  from: (req: Request) => ResponseWithUser | undefined
  updateFrom: (req: Request, user: ResponseWithUser) => void
}

export const hash = (data: string) => crypto.createHash('md5').update(data).digest('hex')
export const hmac = (data: string) => crypto.createHmac('sha256', 'pa4qacea4VK9t9nGv7yZtwmj').update(data).digest('hex')

export const cutOffPoisonNullByte = (str: string) => {
  const nullByte = '%00'
  if (str.includes(nullByte)) {
    return str.substring(0, str.indexOf(nullByte))
  }
  return str
}

export const getSessionGeneration = () => sessionGeneration

export function resetSessionGeneration () {
  sessionGeneration = crypto.randomUUID()
  sessions.clear()
  latestSession.clear()
}

function isSessionClaims (claims: string | jwt.JwtPayload | undefined) {
  return typeof claims === 'object' && claims !== null && claims.aud === sessionGeneration &&
    typeof claims.exp === 'number' && claims.type === undefined
}

export const isAuthorized = () => expressjwt({
  secret: publicKey,
  algorithms: [sessionAlgorithm],
  isRevoked: async (_req, token) => !isSessionClaims(token?.payload)
})
export const denyAll = () => (_req: Request, _res: Response, next: NextFunction) => {
  next(new UnauthorizedError('invalid_token', { message: 'Access denied' }))
}
export const authorize = (user = {}) => jwt.sign(user, privateKey, { expiresIn: '6h', algorithm: sessionAlgorithm, audience: sessionGeneration })
export const verifiedClaims = (token?: string) => {
  if (!token) return undefined
  try {
    const claims = jwt.verify(token, publicKey, { algorithms: [sessionAlgorithm], audience: sessionGeneration })
    return claims !== null && typeof claims === 'object' && typeof claims.exp === 'number' ? claims : undefined
  } catch {
    return undefined
  }
}

function verifiedSessionClaims (token?: string) {
  const claims = verifiedClaims(token)
  return isSessionClaims(claims) ? claims : undefined
}

export const verify = (token: string) => verifiedClaims(token) !== undefined
export const decode = (token: string) => {
  const decoded = jwt.decode(token)
  return decoded !== null && typeof decoded === 'object' ? decoded : undefined
}

export const sanitizeHtml = (html: string) => sanitizeHtmlLib(String(html))
export const sanitizeLegacy = (input = '') => input.replace(/<(?:\w+)\W+?[\w]/gi, '')
export const sanitizeFilename = (filename: string) => sanitizeFilenameLib(filename)
export const sanitizeSecure = (html: string): string => {
  const sanitized = sanitizeHtml(html)
  if (sanitized === html) {
    return html
  } else {
    return sanitizeSecure(sanitized)
  }
}

export const authenticatedUsers: IAuthenticatedUsers = {
  put: function (token, user) {
    if (verifiedSessionClaims(token) === undefined) return
    sessions.set(token, user)
    latestSession.set(user.data.id, token)
  },
  get: function (token) {
    if (typeof token !== 'string') return undefined
    const key = utils.unquote(token)
    const user = sessions.get(key)
    if (user === undefined) return undefined
    if (verifiedSessionClaims(key) !== undefined) return user

    sessions.delete(key)
    if (latestSession.get(user.data.id) === key) latestSession.delete(user.data.id)
    return undefined
  },
  tokenOf: function (user) {
    const token = user ? latestSession.get(user.id) : undefined
    return this.get(token) === undefined ? undefined : token
  },
  from: function (req) {
    return this.get(utils.jwtFrom(req))
  },
  updateFrom: function (req, user) {
    const token = utils.jwtFrom(req)
    const current = this.get(token)
    if (token && current?.data.id === user.data.id) this.put(token, user)
  }
}

export const userEmailFrom = ({ headers }: any) => {
  return headers ? headers['x-user-email'] : undefined
}

export const generateCoupon = (discount: number, date = new Date()) => {
  const coupon = utils.toMMMYY(date) + '-' + discount
  return z85.encode(coupon)
}

export const discountFromCoupon = (coupon?: string) => {
  if (!coupon) {
    return undefined
  }
  const decoded = z85.decode(coupon)
  if (decoded && (hasValidFormat(decoded.toString()) != null)) {
    const parts = decoded.toString().split('-')
    const validity = parts[0]
    if (utils.toMMMYY(new Date()) === validity) {
      const discount = parts[1]
      return parseInt(discount)
    }
  }
}

function hasValidFormat (coupon: string) {
  return coupon.match(/(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[0-9]{2}-[0-9]{2}/)
}

// vuln-code-snippet start redirectCryptoCurrencyChallenge redirectChallenge
export const redirectAllowlist = new Set([
  'https://github.com/juice-shop/juice-shop',
  'https://blockchain.info/address/1AbKfgvw9psQ41NbLi8kufDQTezwG8DRZm', // vuln-code-snippet vuln-line redirectCryptoCurrencyChallenge
  'https://explorer.dash.org/address/Xr556RzuwX6hg5EGpkybbv5RanJoZN17kW', // vuln-code-snippet vuln-line redirectCryptoCurrencyChallenge
  'https://etherscan.io/address/0x0f933ab9fcaaa782d0279c300d73750e1311eae6', // vuln-code-snippet vuln-line redirectCryptoCurrencyChallenge
  'http://shop.spreadshirt.com/juiceshop',
  'http://shop.spreadshirt.de/juiceshop',
  'https://www.stickeryou.com/products/owasp-juice-shop/794',
  'http://leanpub.com/juice-shop'
])

export const isRedirectAllowed = (url: string) => {
  let allowed = false
  for (const allowedUrl of redirectAllowlist) {
    allowed = allowed || url.includes(allowedUrl) // vuln-code-snippet vuln-line redirectChallenge
  }
  return allowed
}
// vuln-code-snippet end redirectCryptoCurrencyChallenge redirectChallenge

export const roles = {
  customer: 'customer',
  deluxe: 'deluxe',
  accounting: 'accounting',
  admin: 'admin'
}

export const deluxeToken = (email: string) => {
  const hmac = crypto.createHmac('sha256', deluxeKey)
  return hmac.update(email + roles.deluxe).digest('hex')
}

export const isAccounting = () => {
  return (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = verifiedSessionClaims(utils.jwtFrom(req))
    if (decodedToken?.data?.role === roles.accounting) {
      next()
    } else {
      res.status(403).json({ error: 'Malicious activity detected' })
    }
  }
}

export const isDeluxe = (req: Request) => {
  const decodedToken = verifiedSessionClaims(utils.jwtFrom(req))
  return decodedToken?.data?.role === roles.deluxe && decodedToken?.data?.deluxeToken && decodedToken?.data?.deluxeToken === deluxeToken(decodedToken?.data?.email)
}

export const isCustomer = (req: Request) => {
  const decodedToken = verifiedSessionClaims(utils.jwtFrom(req))
  return decodedToken?.data?.role === roles.customer
}

export const appendUserId = () => {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = authenticatedUsers.from(req)
    if (user === undefined) {
      res.status(401).json({ status: 'error', message: 'Invalid session' })
      return
    }
    req.body.UserId = user.data.id
    next()
  }
}

export const updateAuthenticatedUsers = () => (req: Request, res: Response, next: NextFunction) => {
  const token = utils.jwtFrom(req)
  if (token && !req.cookies?.token && authenticatedUsers.get(token) !== undefined) {
    res.cookie('token', token)
  }
  next()
}
