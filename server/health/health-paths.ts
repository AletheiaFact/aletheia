const HEALTH_CHECK_PATHS = [
    "/api/health",
    "/api/health/live",
    "/api/health/ready",
];

/**
 * True for the Kubernetes probe paths. The global guards let these requests
 * through before they do any lookup: a slow or failing lookup there (e.g. a
 * DNS outage) fails the probe and takes a healthy pod out of the load balancer.
 */
export const isHealthCheckUrl = (url: string): boolean =>
    HEALTH_CHECK_PATHS.includes(url.split("?")[0]);
