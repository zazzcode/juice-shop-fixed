describe('/b2b/v2/orders', () => {
  const orderLineCases = [
    ['plain text', 'Orange juice, quantity two'],
    ['structured data', [{ product: 'Orange juice', quantity: 2 }]]
  ] as const

  for (const [label, orderLinesData] of orderLineCases) {
    it(`submits a B2B order with ${label}`, () => {
      cy.login({ email: 'admin', password: 'admin123' })
      cy.window().then((window) => {
        cy.request({
          method: 'POST',
          url: '/b2b/v2/orders',
          headers: { Authorization: `Bearer ${window.localStorage.getItem('token')}` },
          body: { cid: 'rehearsal-order', orderLinesData }
        }).then((response) => {
          expect(response.status).to.equal(200)
          expect(response.body.cid).to.equal('rehearsal-order')
          expect(response.body.orderNo).to.be.a('string')
          expect(response.body.paymentDue).to.be.a('string')
        })
      })
    })
  }
})
