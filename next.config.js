const { i18n } = require('./next-i18next.config');

module.exports = {
    productionBrowserSourceMaps: true,
    distDir: "./dist/.next",
    // Dev runs on 127.0.0.1 to match Kratos cookies (ory_config/kratos.yml).
    // Next always allows localhost; any origin not listed here gets blocked.
    allowedDevOrigins: ["127.0.0.1"],
    i18n,
    webpack(config, { nextRuntime }) {
        if (nextRuntime === "nodejs") {
            // Nest loads Yjs with require() (y-websocket/bin/utils). By default
            // SSR import()s these packages, which loads the ESM build as a
            // second Yjs in the same process. Keep SSR on the CommonJS builds.
            config.externals = [
                {
                    yjs: "commonjs yjs",
                    "@remirror/extension-yjs": "commonjs @remirror/extension-yjs",
                },
                ...[].concat(config.externals || []),
            ];
        }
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