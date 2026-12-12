/*
 * Copyright (c) 2014-2026 Bjoern Kimminich & the OWASP Juice Shop contributors.
 * SPDX-License-Identifier: MIT
 */

import { randomUUID } from 'node:crypto'

interface ReviewDocument {
  product: number
  message: string
  author: string
  likesCount: number
  likedBy: string[]
  liked?: boolean
}

interface OrderDocument {
  orderId: string
  email?: string
  totalPrice: number
  bonus: number
  products: unknown[]
  eta: string
  delivered: boolean
  promotionalAmount?: string
  paymentId?: unknown
  addressId?: unknown
  deliveryPrice?: number
}

type Stored<T> = T & { _id: string }
type Increments<T> = Partial<{ [K in keyof T as T[K] extends number ? K : never]: number }>

class Collection<T extends object> {
  private readonly documents = new Map<string, Stored<T>>()

  async insert (value: T) {
    const _id = randomUUID()
    this.documents.set(_id, { ...structuredClone(value), _id })
    return _id
  }

  private matches (document: Stored<T>, filter: Partial<Stored<T>>) {
    return (Object.keys(filter) as Array<keyof Stored<T>>).every(key => document[key] === filter[key])
  }

  async find (filter: Partial<Stored<T>> = {}) {
    return Array.from(this.documents.values())
      .filter(document => this.matches(document, filter))
      .map(document => structuredClone(document))
  }

  async findOne (filter: Partial<Stored<T>>) {
    for (const document of this.documents.values()) {
      if (this.matches(document, filter)) return structuredClone(document)
    }
  }

  async count (filter: Partial<Stored<T>> = {}) {
    let count = 0
    for (const document of this.documents.values()) {
      if (this.matches(document, filter)) count++
    }
    return count
  }

  async update ({ _id }: { _id: string }, changes: { $set?: Partial<T>, $inc?: Increments<T> }) {
    const current = this.documents.get(_id)
    if (current === undefined) return { modified: 0, original: [], updated: [] }

    const updated = { ...structuredClone(current), ...structuredClone(changes.$set), _id }
    for (const [field, increment] of Object.entries(changes.$inc ?? {})) {
      const key = field as keyof Stored<T>
      const value = updated[key]
      if (typeof value !== 'number' || typeof increment !== 'number') throw new Error(`Cannot increment nonnumeric field ${field}`)
      Object.assign(updated, { [field]: value + increment })
    }
    this.documents.set(_id, updated)
    return { modified: 1, original: [structuredClone(current)], updated: [structuredClone(updated)] }
  }
}

export const reviewsCollection = new Collection<ReviewDocument>()
export const ordersCollection = new Collection<OrderDocument>()
