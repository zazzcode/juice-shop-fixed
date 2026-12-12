describe('/dataerasure', () => {
  beforeEach(() => {
    cy.login({ email: 'admin', password: 'admin123' })
  })

  it('renders the built-in erasure result when the request includes a layout field', () => {
    cy.window().then((window) => {
      cy.request({
        method: 'POST',
        url: '/dataerasure',
        headers: { Cookie: `token=${window.localStorage.getItem('token')}` },
        body: { layout: 'custom-layout' }
      }).then((response) => {
        expect(response.status).to.equal(200)
        expect(response.body).to.include('Your erasure request will be processed shortly')
        expect(response.body).not.to.include('custom-layout')
      })
    })
  })
})
