// Browser calls /api/* on the same origin; Next proxies it to the FastAPI backend (no CORS needed).
module.exports = {
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${process.env.API_URL || 'http://localhost:8000'}/:path*` }];
  },
};
