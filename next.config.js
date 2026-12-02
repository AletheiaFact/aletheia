const { i18n } = require('./next-i18next.config');

module.exports = {
    productionBrowserSourceMaps: true,
    distDir: "./dist/.next",
    // Dev runs on 127.0.0.1 to match Kratos cookies (ory_config/kratos.yml).
    // Next always allows localhost; any origin not listed here gets blocked.
    allowedDevOrigins: ["127.0.0.1"],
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