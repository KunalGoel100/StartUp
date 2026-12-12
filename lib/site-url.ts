export function getSiteUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const deploymentHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const value =
    configuredUrl ||
    (deploymentHost ? `https://${deploymentHost}` : "http://localhost:3000");

  return new URL(value.includes("://") ? value : `https://${value}`).origin;
}
