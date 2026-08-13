(() => {
  'use strict'

  const SOURCE = 'NTUST_GPA_COLLECTOR'
  const ENDPOINT = /^\/api\/grades\/[A-Za-z0-9_-]+\/\d{4}$/

  const safeEndpoint = value => {
    try {
      const url = new URL(value, window.location.href)
      if (url.origin !== 'https://myntust.com' || !ENDPOINT.test(url.pathname)) return null
      return `${url.origin}${url.pathname}`
    } catch {
      return null
    }
  }

  const publish = (url, data) => {
    try {
      const endpoint = safeEndpoint(url)
      if (!endpoint || !data || typeof data !== 'object') return
      window.postMessage({ source: SOURCE, type: 'GRADE_RESPONSE', status: 200, url: endpoint, data }, window.origin)
    } catch {
      // Collector errors must never affect the host page.
    }
  }

  const publishAccessDenied = (url, status) => {
    try {
      const endpoint = safeEndpoint(url)
      if (!endpoint || (status !== 401 && status !== 403)) return
      window.postMessage({ source: SOURCE, type: 'GRADE_ACCESS_DENIED', status, url: endpoint }, window.location.origin)
    } catch {}
  }

  try {
    const originalFetch = window.fetch
    window.fetch = async function (...args) {
      const response = await Reflect.apply(originalFetch, this, args)
      try {
        const request = args[0]
        const init = args[1]
        const method = String(init?.method || (request instanceof Request ? request.method : 'GET')).toUpperCase()
        const endpoint = safeEndpoint(response.url)
        if (method === 'GET' && endpoint) {
          if (response.status === 200) {
            const clone = response.clone()
            void clone.json().then(data => publish(endpoint, data)).catch(() => undefined)
          } else if (response.status === 401 || response.status === 403) {
            publishAccessDenied(endpoint, response.status)
          }
        }
      } catch {
        // Always return the original response unchanged.
      }
      return response
    }
  } catch {
    // A failed patch must not affect the page.
  }

  try {
    const originalOpen = XMLHttpRequest.prototype.open
    const originalSend = XMLHttpRequest.prototype.send
    const requestMeta = new WeakMap()

    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      try { requestMeta.set(this, { method: String(method).toUpperCase(), url: String(url) }) } catch {}
      return Reflect.apply(originalOpen, this, [method, url, ...rest])
    }

    XMLHttpRequest.prototype.send = function (...args) {
      try {
        this.addEventListener('load', () => {
          try {
            const meta = requestMeta.get(this)
            const endpoint = safeEndpoint(this.responseURL || meta?.url)
            if (!meta || meta.method !== 'GET' || !endpoint) return
            if (this.status === 401 || this.status === 403) {
              publishAccessDenied(endpoint, this.status)
              return
            }
            if (this.status !== 200) return
            let data
            if (this.responseType === 'json') data = this.response
            else data = JSON.parse(this.responseText)
            publish(endpoint, data)
          } catch {}
        }, { once: true })
      } catch {}
      return Reflect.apply(originalSend, this, args)
    }
  } catch {
    // XHR fallback is optional and fully isolated.
  }
})()
