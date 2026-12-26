const { i18n } = require('./next-i18next.config');

module.exports = {
    productionBrowserSourceMaps: true,
    distDir: "./dist/.next",
    // Hosts that may load the dev assets: Kratos cookies use 127.0.0.1
    // (ory_config/kratos.yml), docker-compose.traefik.yaml uses aletheia.local.
    // Next always allows localhost and blocks any origin not listed here.
    allowedDevOrigins: ["127.0.0.1", "aletheia.local"],
    i18n,
    webpack(config) {
        return config;
    },
    images: {
        domains: [
            'i.creativecommons.org',
            'upload.wikimedia.org'
        ]
    },
    compiler: {
        styledComponents: {
            ssr: true,
            displayName: true,
        },
    },
};