const { i18n } = require('./next-i18next.config');

module.exports = {
    productionBrowserSourceMaps: true,
    distDir: "./dist/.next",
    // The dev badge logs "[HMR] Invalid message: isrManifest" on every load:
    // with the pages router it reads window.next.router before it exists.
    // Compile and runtime errors still open the overlay.
    devIndicators: false,
    // Dev runs on 127.0.0.1 to match Kratos cookies (ory_config/kratos.yml).
    // Next always allows localhost; any origin not listed here gets blocked.
    allowedDevOrigins: ["127.0.0.1"],
    i18n,
    // Next bundles @mui/material for SSR. Left external, the date picker loads
    // a second copy of it, and its server HTML differs from the browser's.
    transpilePackages: ["@mui/x-date-pickers"],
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
        remotePatterns: [
            { hostname: 'i.creativecommons.org' },
            { hostname: 'upload.wikimedia.org' }
        ]
    },
    compiler: {
        styledComponents: {
            ssr: true,
            displayName: true,
        },
    },
};