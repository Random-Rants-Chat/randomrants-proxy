var headerBlacklist = require("../header-blacklist.js");
var http = require("http");
var config = require("../config.js");
var serverModule = config.serverModule;
var headerBlacklist = require("../header-blacklist.js");

function onHTTPRequest(req, res) {
  var proxyHeaders = req.headers || {};

  // Clean headers using case-insensitive check or direct deletion
  for (var blockedHeader of headerBlacklist) {
    delete proxyHeaders[blockedHeader.toLowerCase()];
  }

  proxyHeaders["origin"] = config.targetOrigin;
  proxyHeaders["host"] = config.targetOrigin;

  var proxyReq = serverModule.request({
    host: config.targetHost,
    method: req.method,
    path: req.url,
    headers: proxyHeaders
  }, (proxyRes) => {
    var headers = proxyRes.headers || {};

    for (var blockedHeader of headerBlacklist) {
      delete headers[blockedHeader.toLowerCase()];
    }

    // 1. CRITICAL: Forward the exact status code from the target server (e.g., 304, 404, 200)
    res.writeHead(proxyRes.statusCode, headers);

    // 2. 304 Not Modified and 204 No Content responses must not have a piped body
    if (proxyRes.statusCode === 304 || proxyRes.statusCode === 204) {
      proxyRes.resume(); // Drain the response stream
      res.end();
      return;
    }

    proxyRes.pipe(res);
  });

  proxyReq.on('error', (err) => {
    console.error('Proxy Request Error:', err.message);
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain' });
    }
    res.end('Bad Gateway');
  });

  if (req.method === "POST" || req.method === "PUT" || req.method === "PATCH") {
    req.pipe(proxyReq);
  } else {
    proxyReq.end("");
  }
}

module.exports = {onHTTPRequest};
